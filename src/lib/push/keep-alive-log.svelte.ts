import { isIosPlatform } from "#lib/platform/os.ts";

/**
 * Diagnostics for the iOS keep-alive. Records, with timestamps only (no
 * positions, no message content, no account data), when the page was alive,
 * when it was not, and what reached it. A page that iOS suspends cannot run
 * its heartbeat timer, so gaps between heartbeats show the suspensions.
 *
 * Nothing here may cost the UI thread time: adding an entry is a push onto a
 * small array and a counter bump. Persisting is asynchronous (IndexedDB), in
 * batches, and the statistics are kept up to date incrementally, so reading
 * the summary never scans the log.
 */
const DB_NAME = "open-grind-keep-alive-log";
const STORE = "entries";
const MAX_ENTRIES = 3000;
const HEARTBEAT_MS = 30_000;
const GAP_MS = 90_000;
const FLUSH_MS = 5000;

export interface LogEntry {
	/** Epoch milliseconds. */
	t: number;
	kind: string;
	detail?: string;
}

function pad(value: number): string {
	return String(value).padStart(2, "0");
}

function clock(t: number): string {
	const d = new Date(t);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function duration(ms: number): string {
	const s = Math.round(ms / 1000);
	if (s < 120) return `${s}s`;
	const m = Math.round(s / 60);
	return m < 120 ? `${m}min` : `${(m / 60).toFixed(1)}h`;
}

function openDb(): Promise<IDBDatabase | null> {
	return new Promise((resolve) => {
		if (typeof indexedDB === "undefined") return resolve(null);
		try {
			const request = indexedDB.open(DB_NAME, 1);
			request.onupgradeneeded = () => {
				request.result.createObjectStore(STORE, { autoIncrement: true });
			};
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => resolve(null);
			request.onblocked = () => resolve(null);
		} catch {
			resolve(null);
		}
	});
}

function done(transaction: IDBTransaction): Promise<void> {
	return new Promise((resolve) => {
		transaction.oncomplete = () => resolve();
		transaction.onerror = () => resolve();
		transaction.onabort = () => resolve();
	});
}

class KeepAliveLog {
	/** Plain on purpose, never reactive. */
	entries: LogEntry[] = [];
	#unsaved: LogEntry[] = [];
	#db: Promise<IDBDatabase | null> | null = null;
	#flushTimer: ReturnType<typeof setTimeout> | null = null;
	#flushing: Promise<void> = Promise.resolve();
	#timer: ReturnType<typeof setInterval> | null = null;
	#lastBeat = 0;
	#listening = false;
	#events = 0;

	// Incremental statistics, so the summary is O(1).
	#counts = new Map<string, number>();
	#eventTotal = 0;
	#gapCount = 0;
	#longestGap = 0;
	#notified: LogEntry[] = [];

	#database(): Promise<IDBDatabase | null> {
		this.#db ??= openDb();
		return this.#db;
	}

	#tally(entry: LogEntry): void {
		this.#counts.set(entry.kind, (this.#counts.get(entry.kind) ?? 0) + 1);
		if (entry.kind === "ws")
			this.#eventTotal += parseInt(entry.detail ?? "0", 10) || 0;
		if (entry.kind === "notified") this.#notified.push(entry);
		if (entry.kind === "gap") {
			this.#gapCount++;
			const ms = Number(entry.detail?.split(" ")[0] ?? 0);
			if (ms > this.#longestGap) this.#longestGap = ms;
		}
	}

	#retally(): void {
		this.#counts.clear();
		this.#eventTotal = 0;
		this.#gapCount = 0;
		this.#longestGap = 0;
		this.#notified = [];
		for (const entry of this.entries) this.#tally(entry);
	}

	add(kind: string, detail?: string): void {
		if (!isIosPlatform()) return;
		const entry: LogEntry = { t: Date.now(), kind };
		if (detail !== undefined) entry.detail = detail;
		this.entries.push(entry);
		if (this.entries.length > MAX_ENTRIES * 1.2) {
			this.entries.splice(0, this.entries.length - MAX_ENTRIES);
			this.#retally();
		}
		this.#unsaved.push(entry);
		this.#tally(entry);
		this.#scheduleFlush();
	}

	#scheduleFlush({ soon = false }: { soon?: boolean } = {}): void {
		if (this.#flushTimer && !soon) return;
		if (this.#flushTimer) clearTimeout(this.#flushTimer);
		this.#flushTimer = setTimeout(
			() => {
				this.#flushTimer = null;
				this.#flushing = this.#flushing.then(() => this.#flush());
			},
			soon ? 0 : FLUSH_MS,
		);
	}

	async #flush(): Promise<void> {
		if (this.#unsaved.length === 0) return;
		const batch = this.#unsaved;
		this.#unsaved = [];
		const db = await this.#database();
		if (!db) return;
		try {
			const transaction = db.transaction(STORE, "readwrite");
			const store = transaction.objectStore(STORE);
			for (const entry of batch) store.add(entry);
			await done(transaction);
		} catch {
			// Persisting is best effort, the in-memory log still works.
		}
	}

	/** Loads the previous sessions in the background and trims old entries. */
	async #restore(): Promise<void> {
		const db = await this.#database();
		if (!db) return;
		try {
			const stored = await new Promise<LogEntry[]>((resolve) => {
				const request = db
					.transaction(STORE, "readonly")
					.objectStore(STORE)
					.getAll();
				request.onsuccess = () => resolve(request.result as LogEntry[]);
				request.onerror = () => resolve([]);
			});
			if (stored.length === 0) return;
			const last = stored[stored.length - 1];
			// Runs before the first flush, so nothing here is stored twice.
			const merged = [...stored, ...this.entries];
			this.entries = merged.slice(-MAX_ENTRIES);
			this.#retally();
			this.add(
				"previous",
				`${duration(Date.now() - last.t)} since the last entry of the previous run`,
			);
			if (stored.length > MAX_ENTRIES * 1.2) await this.#trim(db);
		} catch {
			// Best effort.
		}
	}

	async #trim(db: IDBDatabase): Promise<void> {
		const transaction = db.transaction(STORE, "readwrite");
		const store = transaction.objectStore(STORE);
		const keys = await new Promise<IDBValidKey[]>((resolve) => {
			const request = store.getAllKeys();
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => resolve([]);
		});
		const cut = keys.length - MAX_ENTRIES;
		if (cut > 0) store.delete(IDBKeyRange.upperBound(keys[cut - 1]));
		await done(transaction);
	}

	/** Called whenever the keep-alive starts, once per app launch is enough. */
	begin(): void {
		if (!isIosPlatform() || typeof document === "undefined") return;
		if (this.#listening) return;
		this.#listening = true;
		// Only the iOS version, no device or account identifiers.
		const ios = /OS (\d+[_.]\d+(?:[_.]\d+)?)/.exec(navigator.userAgent);
		this.add("env", `iOS ${ios ? ios[1].replaceAll("_", ".") : "unknown"}`);
		this.add("launch");
		this.#flushing = this.#flushing.then(() => this.#restore());
		this.#lastBeat = Date.now();
		this.#timer = setInterval(() => this.#beat(), HEARTBEAT_MS);
		document.addEventListener("visibilitychange", () => {
			this.add("visibility", document.visibilityState);
			if (document.visibilityState === "hidden")
				this.#scheduleFlush({ soon: true });
		});
		window.addEventListener("pagehide", () => {
			this.add("pagehide");
			this.#scheduleFlush({ soon: true });
		});
		window.addEventListener("pageshow", () => this.add("pageshow"));
		document.addEventListener("freeze", () => this.add("freeze"));
		document.addEventListener("resume", () => this.add("resume"));
		window.addEventListener("online", () => this.add("online"));
		window.addEventListener("offline", () => this.add("offline"));
	}

	/** Counts an incoming event cheaply, it is written out with the heartbeat. */
	countEvent(): void {
		this.#events++;
	}

	#beat(): void {
		const now = Date.now();
		const gap = now - this.#lastBeat;
		this.#lastBeat = now;
		if (gap > GAP_MS)
			this.add("gap", `${gap} ms (${duration(gap)}) without running, app ${document.visibilityState}`);
		this.add("beat", document.visibilityState);
		if (this.#events > 0) {
			this.add("ws", `${this.#events} events`);
			this.#events = 0;
		}
	}

	end(): void {
		if (this.#timer) clearInterval(this.#timer);
		this.#timer = null;
	}

	clear(): void {
		this.entries = [];
		this.#unsaved = [];
		this.#retally();
		this.#flushing = this.#flushing.then(async () => {
			const db = await this.#database();
			if (!db) return;
			try {
				const transaction = db.transaction(STORE, "readwrite");
				transaction.objectStore(STORE).clear();
				await done(transaction);
			} catch {
				// Best effort.
			}
		});
	}

	summary(): string[] {
		const e = this.entries;
		if (e.length === 0) return ["No entries yet."];
		const count = (kind: string) => this.#counts.get(kind) ?? 0;
		return [
			`Log from ${clock(e[0].t)} to ${clock(e[e.length - 1].t)}`,
			`Launches: ${count("launch")}, heartbeats: ${count("beat")}`,
			`Suspension gaps: ${this.#gapCount}, longest: ${this.#longestGap ? duration(this.#longestGap) : "none"}`,
			`Location fixes: ${count("fix")}, location errors: ${count("fix-error")}`,
			`Events received: ${this.#eventTotal}, notifications shown: ${count("notified")}`,
		];
	}

	text(): string {
		return [
			"Open Grind keep-alive log",
			...this.summary(),
			"",
			"Notifications shown (time, category, app state):",
			...(this.#notified.length
				? this.#notified.map((x) => `  ${clock(x.t)} ${x.detail ?? ""}`)
				: ["  none"]),
			"",
			"Full log:",
			...this.entries.map(
				(x) => `${clock(x.t)} ${x.kind}${x.detail ? ` ${x.detail}` : ""}`,
			),
		].join("\n");
	}
}

export const keepAliveLog = new KeepAliveLog();
