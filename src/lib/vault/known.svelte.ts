import { invoke } from "@tauri-apps/api/core";
import { SvelteMap } from "svelte/reactivity";
import z from "zod";

import type { VaultItem } from "./model";

type Held = Pick<VaultItem, "origin" | "group">;

const heldGroupSchema = z.object({
	origins: z.array(z.string()),
	profileId: z.number().nullable(),
});
type HeldGroup = z.infer<typeof heldGroupSchema>;

const savedSchema = z.array(
	z.tuple([
		z.string(),
		// An older version kept no more than the origins.
		z
			.array(z.string())
			.transform(
				(origins): HeldGroup => ({
					...{ origins, profileId: null },
				}),
			)
			.or(heldGroupSchema),
	]),
);

/**
 * Which albums and photos are in the vault, known while it is locked too, so
 * that a chat can say it. Encrypted, and only what they are called at Grindr.
 */
export class VaultKnown {
	readonly #groups = new SvelteMap<string, HeldGroup>();
	#loading: Promise<void> | null = null;
	#writing: Promise<unknown> = Promise.resolve();

	load(): Promise<void> {
		this.#loading ??= (async () => {
			const text = await invoke<string | null>("vault_known_load");
			const saved = savedSchema.parse(JSON.parse(text ?? "[]"));
			for (const [group, held] of saved)
				if (!this.#groups.has(group)) this.#groups.set(group, held);
		})().catch((error: unknown) => {
			this.#loading = null;
			console.error("Could not read what is in the vault", error);
		});
		return this.#loading;
	}

	has(group: string, origin?: string): boolean {
		const origins = this.#groups.get(group)?.origins;
		return (
			origins !== undefined &&
			(origin === undefined || origins.includes(origin))
		);
	}

	/** How many of an album, or of one person's pictures. */
	count(group: string): number {
		return this.#groups.get(group)?.origins.length ?? 0;
	}

	/** How many photos and videos this person sent or shared. */
	countFrom(profileId: number): number {
		return [...this.#groups.values()]
			.filter((group) => group.profileId === profileId)
			.reduce((sum, { origins }) => sum + origins.length, 0);
	}

	#hold({ group, origin }: Held): void {
		const before = this.#groups.get(group.id);
		this.#groups.set(group.id, {
			origins: [...(before?.origins ?? []), origin],
			profileId: group.profileId ?? before?.profileId ?? null,
		});
	}

	add(held: Held): void {
		this.#hold(held);
		this.#save();
	}

	/** The vault is open, so this is all there is. */
	replace(items: readonly Held[]): void {
		this.#loading = Promise.resolve();
		const groups = new Map<string, HeldGroup>();
		for (const { group, origin } of items) {
			const held = groups.get(group.id);
			if (held === undefined)
				groups.set(group.id, {
					...{
						origins: [origin],
						profileId: group.profileId ?? null,
					},
				});
			else {
				held.origins.push(origin);
				held.profileId = group.profileId ?? held.profileId;
			}
		}
		this.#groups.clear();
		for (const [id, held] of groups) this.#groups.set(id, held);
		this.#save();
	}

	#save(): void {
		const content = JSON.stringify([...this.#groups]);
		this.#writing = this.#writing
			.then(() => invoke("vault_known_save", { content }))
			.catch((error: unknown) =>
				console.error("Could not note what is in the vault", error),
			);
	}
}

export const vaultKnown = new VaultKnown();
