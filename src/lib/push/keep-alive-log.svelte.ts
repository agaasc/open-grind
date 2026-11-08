import { isIosPlatform } from "#lib/platform/os.ts";

/**
 * Diagnostics for the iOS keep-alive. Records, with timestamps only (no
 * positions, no message content), when the page was alive, when it was not,
 * and what reached it. A page that iOS suspends cannot run its heartbeat
 * timer, so gaps between heartbeats show the suspensions.
 */
const STORAGE_KEY = "openGrindKeepAliveLog";
const MAX_ENTRIES = 3000;
const HEARTBEAT_MS = 30_000;
const GAP_MS = 90_000;

export interface LogEntry {
	/** Epoch milliseconds. */
	t: number;
	kind: string;
	detail?: string;
}

function load(): LogEntry[] {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		const parsed: unknown = raw ? JSON.parse(raw) : [];
		return Array.isArray(parsed) ? (parsed as LogEntry[]) : [];
	} catch {
		return [];
	}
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

class KeepAliveLog {
	/** Plain on purpose: a reactive array made every entry cost the UI thread. */
	entries: LogEntry[] = load();
	#events = 0;
	#saveTimer: ReturnType<typeof setTimeout> | null = null;
	#timer: ReturnType<typeof setInterval> | null = null;
	#lastBeat = 0;
	#listening = false;

	/** Saves soon rather than on every entry, and right away when hidden. */
	#save({ now = false }: { now?: boolean } = {}): void {
		if (now) this.#flush();
		else this.#saveTimer ??= setTimeout(() => this.#flush(), 1000);
	}

	#flush(): void {
		if (this.#saveTimer) clearTimeout(this.#saveTimer);
		this.#saveTimer = null;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
		} catch {
			// Storage can be unavailable, the log then lives in memory only.
		}
	}

	add(kind: string, detail?: string): void {
		if (!isIosPlatform() || typeof localStorage === "undefined") return;
		const entry: LogEntry = { t: Date.now(), kind };
		if (detail !== undefined) entry.detail = detail;
		this.entries.push(entry);
		if (this.entries.length > MAX_ENTRIES)
			this.entries.splice(0, this.entries.length - MAX_ENTRIES);
		this.#save();
	}

	/** Called whenever the keep-alive starts, once per app launch is enough. */
	begin(): void {
		if (!isIosPlatform() || typeof document === "undefined") return;
		if (this.#listening) return;
		this.#listening = true;
		const last = this.entries.at(-1);
		// Only the iOS version, no device or account identifiers.
		const ios = /OS (\d+[_.]\d+(?:[_.]\d+)?)/.exec(navigator.userAgent);
		this.add("env", `iOS ${ios ? ios[1].replaceAll("_", ".") : "unknown"}`);
		this.add(
			"launch",
			last ? `${duration(Date.now() - last.t)} after the last entry` : "first run",
		);
		this.#lastBeat = Date.now();
		this.#timer = setInterval(() => this.#beat(), HEARTBEAT_MS);
		document.addEventListener("visibilitychange", () => {
			this.add("visibility", document.visibilityState);
			if (document.visibilityState === "hidden") this.#save({ now: true });
		});
		window.addEventListener("pagehide", () => {
			this.add("pagehide");
			this.#save({ now: true });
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
			this.add(
				"gap",
				`${duration(gap)} without running (${document.visibilityState})`,
			);
		this.add("beat", document.visibilityState);
		if (this.#events > 0) {
			this.add("ws", `${this.#events} events`);
			this.#events = 0;
		}
	}

	end(): void {
		if (this.#timer) clearInterval(this.#timer);
		this.#timer = null;
		// Listeners stay, they only log. begin() will not add them twice.
	}

	clear(): void {
		this.entries.length = 0;
		this.#save({ now: true });
	}

	summary(): string[] {
		const e = this.entries;
		if (e.length === 0) return ["No entries yet."];
		const count = (kind: string) => e.filter((x) => x.kind === kind).length;
		const gaps = e.filter((x) => x.kind === "gap");
		const gapMs = (x: LogEntry) => {
			const m = /^(\d+(?:\.\d+)?)(s|min|h)/.exec(x.detail ?? "");
			if (!m) return 0;
			return (
				Number(m[1]) * (m[2] === "h" ? 3_600_000 : m[2] === "min" ? 60_000 : 1000)
			);
		};
		const longest = gaps.reduce((a, g) => Math.max(a, gapMs(g)), 0);
		return [
			`Log from ${clock(e[0].t)} to ${clock(e[e.length - 1].t)}`,
			`Launches: ${count("launch")}, heartbeats: ${count("beat")}`,
			`Suspension gaps: ${gaps.length}, longest: ${longest ? duration(longest) : "none"}`,
			`Location fixes: ${count("fix")}, location errors: ${count("fix-error")}`,
			`Events received: ${e.filter((x) => x.kind === "ws").reduce((n, x) => n + (parseInt(x.detail ?? "0", 10) || 0), 0)}, notifications shown: ${count("notified")}`,
		];
	}

	text(): string {
		return [
			"Open Grind keep-alive log",
			...this.summary(),
			"",
			"Notifications shown (time, category, app state):",
			...(this.entries.filter((x) => x.kind === "notified").length
				? this.entries
						.filter((x) => x.kind === "notified")
						.map((x) => `  ${clock(x.t)} ${x.detail ?? ""}`)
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
