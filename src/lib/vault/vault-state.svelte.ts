import type { VaultKnown } from "./known.svelte";
import {
	type FilledGroup,
	groupItems,
	OWN_GROUP,
	type VaultGroup,
	type VaultItem,
	type VaultSource,
} from "./model";
import { misfiled, type SenderOf } from "./sources";
import type { PickedMedia } from "#lib/platform/media-picker.ts";
import type { KeptFile, VaultStore } from "./store";

const BETWEEN_MS = 400;

export type VaultProgress = {
	groupId: string;
	done: number;
	total: number;
	bytes: number;
};

/** What came of saving several, the ones that were there before left out. */
export type KeepResult = {
	saved: number;
	failed: number;
	bytes: number;
};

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
	readonly #known: Pick<VaultKnown, "add" | "replace"> | undefined;
	readonly #senders: (() => SenderOf) | undefined;
	#busy = false;
	/** Locked for the eyes, but still saving what was started. */
	#finishing = false;

	constructor({
		store,
		wait = () => new Promise((resolve) => setTimeout(resolve, BETWEEN_MS)),
		known,
		senders,
	}: {
		store: VaultStore;
		wait?: () => Promise<void>;
		/** Told of every change, to know the content while it is locked. */
		known?: Pick<VaultKnown, "add" | "replace">;
		/** Reads the chats on this device, to tell whose a picture is. */
		senders?: () => SenderOf;
	}) {
		this.#store = store;
		this.#wait = wait;
		this.#known = known;
		this.#senders = senders;
	}

	async unlock(): Promise<void> {
		if (this.open || this.opening) return;
		this.opening = true;
		try {
			this.items = await this.#store.open();
			this.#known?.replace(this.items);
			this.open = true;
			this.#finishing = false;
			void this.#refile();
		} finally {
			this.opening = false;
		}
	}

	async #refile(): Promise<void> {
		if (this.#senders === undefined) return;
		try {
			const { moved, doubles } = misfiled(this.items, this.#senders());
			for (const item of moved) {
				if (!this.open) return;
				await this.#store.write(item);
				this.items = this.items.map((one) =>
					one.id === item.id ? item : one,
				);
			}
			if (!this.open) return;
			if (doubles.length > 0) await this.remove(doubles);
			else if (moved.length > 0) {
				this.#known?.replace(this.items);
				this.changes += 1;
			}
		} catch (error) {
			console.error("Could not file a picture under its sender", error);
		}
	}

	/** Everything again, after a sync or a restore added some. */
	async renew(): Promise<void> {
		if (!this.open) return;
		this.items = await this.#store.open();
		this.#known?.replace(this.items);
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

	/** Saving something now, and anything else has to wait for it. */
	get busy(): boolean {
		return this.#busy;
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
		if (this.#busy) return { saved: 0, failed: 0, bytes: 0 };
		this.#busy = true;
		const result = { saved: 0, failed: 0, bytes: 0 };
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
				// Only Grindr needs the pause.
				if (done > 0 && source.saved === undefined) await this.#wait();
				if (!this.open && !this.#finishing) {
					result.failed += missing.length - done;
					break;
				}
				try {
					const item = await this.#keepOne({ group, source, order });
					bytes += item.size;
					result.bytes = bytes;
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

	/** One of his own, from the Photos app or the camera. */
	async addFile(media: PickedMedia): Promise<VaultItem> {
		await this.unlock();
		const id = crypto.randomUUID();
		return this.#add({
			id,
			kept: await this.#store.keepFile({ id, media }),
			...{ origin: `own:${id}`, order: 0, group: OWN_GROUP },
		});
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
		return this.#add({ id, kept, origin: source.origin, order, group });
	}

	async #add({
		id,
		kept,
		...rest
	}: { id: string; kept: KeptFile } & Pick<
		VaultItem,
		"origin" | "order" | "group"
	>): Promise<VaultItem> {
		const now = Date.now();
		const item: VaultItem = {
			...{ kind: "photo", id, media: [{ id }] },
			...{ savedAt: now, updatedAt: now },
			...kept,
			...rest,
		};
		await this.#store.write(item);
		if (this.open) this.items = [...this.items, item];
		this.#known?.add(item);
		this.changes += 1;
		return item;
	}

	async remove(ids: readonly string[]): Promise<void> {
		await this.#store.remove([...ids]);
		const gone = new Set(ids);
		this.items = this.items.filter(({ id }) => !gone.has(id));
		this.#known?.replace(this.items);
		this.changes += 1;
	}

	async startOver(): Promise<void> {
		await this.#store.startOver();
		this.#known?.replace([]);
	}

	letOut(ids: readonly string[], way: "photos" | "share"): Promise<boolean> {
		return this.#store.letOut({ ids: [...ids], way });
	}
}
