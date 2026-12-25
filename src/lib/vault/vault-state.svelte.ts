import {
	type FilledGroup,
	groupItems,
	type VaultGroup,
	type VaultItem,
	type VaultSource,
} from "./model";
import type { VaultStore } from "./store";

const BETWEEN_MS = 400;

export type VaultProgress = {
	groupId: string;
	done: number;
	total: number;
	bytes: number;
};

/** What came of saving several, the ones that were there before left out. */
export type KeepResult = { saved: number; failed: number };

export class VaultState {
	open = $state(false);
	opening = $state(false);
	items = $state.raw<VaultItem[]>([]);
	progress = $state.raw<VaultProgress | null>(null);
	/** Goes up with every change made on this device. */
	changes = $state(0);
	readonly groups: FilledGroup[] = $derived(groupItems(this.items));
	readonly #store: VaultStore;
	readonly #wait: () => Promise<void>;
	#busy = false;
	/** Locked for the eyes, but still saving what was started. */
	#finishing = false;

	constructor({
		store,
		wait = () => new Promise((resolve) => setTimeout(resolve, BETWEEN_MS)),
	}: {
		store: VaultStore;
		wait?: () => Promise<void>;
	}) {
		this.#store = store;
		this.#wait = wait;
	}

	async unlock(): Promise<void> {
		if (this.open || this.opening) return;
		this.opening = true;
		try {
			this.items = await this.#store.open();
			this.open = true;
			this.#finishing = false;
		} finally {
			this.opening = false;
		}
	}

	/** Everything again, after a sync or a restore added some. */
	async renew(): Promise<void> {
		if (this.open) this.items = await this.#store.open();
	}

	/** With `finish` a save that runs goes on, and the key goes after it. */
	lock({ finish = false }: { finish?: boolean } = {}): void {
		if (!this.open) return;
		this.open = false;
		this.items = [];
		if (finish && this.#busy) {
			this.#finishing = true;
			return;
		}
		this.#forgetKey();
	}

	#forgetKey(): void {
		this.#finishing = false;
		this.#store.lock().catch((error: unknown) => console.error(error));
	}

	holds(group: string, origin: string): boolean {
		return this.items.some(
			(item) => item.group.id === group && item.origin === origin,
		);
	}

	/**
	 * Saves one after the other, slowly, and opens the vault for it if needed.
	 * Ends early when the vault is locked meanwhile.
	 */
	async keep(
		group: VaultGroup,
		sources: readonly VaultSource[],
	): Promise<KeepResult> {
		if (this.#busy) return { saved: 0, failed: 0 };
		this.#busy = true;
		const result = { saved: 0, failed: 0 };
		try {
			await this.unlock();
			const missing = sources
				.map((source, order) => ({ source, order }))
				.filter(({ source }) => !this.holds(group.id, source.origin));
			let bytes = 0;
			for (const [done, { source, order }] of missing.entries()) {
				this.progress = {
					groupId: group.id,
					...{ done, total: missing.length, bytes },
				};
				if (done > 0) await this.#wait();
				if (!this.open && !this.#finishing) {
					result.failed += missing.length - done;
					break;
				}
				try {
					const item = await this.#keepOne({ group, source, order });
					bytes += item.size;
					result.saved += 1;
				} catch (error) {
					console.error(error);
					result.failed += 1;
				}
			}
		} finally {
			this.#busy = false;
			this.progress = null;
			if (this.#finishing) this.#forgetKey();
		}
		return result;
	}

	async #keepOne({
		group,
		source,
		order,
	}: {
		group: VaultGroup;
		source: VaultSource;
		order: number;
	}): Promise<VaultItem> {
		const id = crypto.randomUUID();
		const kept = await this.#store.keep({ id, source });
		const now = Date.now();
		const item: VaultItem = {
			...{ kind: "photo", id, media: [{ id }] },
			...{ savedAt: now, updatedAt: now },
			...kept,
			...{ origin: source.origin, order, group },
		};
		await this.#store.write(item);
		if (this.open) this.items = [...this.items, item];
		this.changes += 1;
		return item;
	}

	async remove(ids: readonly string[]): Promise<void> {
		await this.#store.remove([...ids]);
		const gone = new Set(ids);
		this.items = this.items.filter(({ id }) => !gone.has(id));
		this.changes += 1;
	}

	async startOver(): Promise<void> {
		await this.#store.startOver();
	}

	letOut(ids: readonly string[], way: "photos" | "share"): Promise<boolean> {
		return this.#store.letOut({ ids: [...ids], way });
	}
}
