import { invoke } from "@tauri-apps/api/core";
import { SvelteMap } from "svelte/reactivity";
import z from "zod";

import type { VaultItem } from "./model";

type Held = Pick<VaultItem, "origin" | "group">;

const savedSchema = z.array(z.tuple([z.string(), z.array(z.string())]));

/**
 * Which albums and photos are in the vault, known while it is locked too, so
 * that a chat can say it. Encrypted, and only what they are called at Grindr.
 */
export class VaultKnown {
	readonly #groups = new SvelteMap<string, readonly string[]>();
	#loading: Promise<void> | null = null;
	#writing: Promise<unknown> = Promise.resolve();

	load(): Promise<void> {
		this.#loading ??= (async () => {
			const text = await invoke<string | null>("vault_known_load");
			const saved = savedSchema.parse(JSON.parse(text ?? "[]"));
			for (const [group, origins] of saved)
				if (!this.#groups.has(group)) this.#groups.set(group, origins);
		})().catch((error: unknown) => {
			this.#loading = null;
			console.error("Could not read what is in the vault", error);
		});
		return this.#loading;
	}

	has(group: string, origin?: string): boolean {
		const origins = this.#groups.get(group);
		return (
			origins !== undefined &&
			(origin === undefined || origins.includes(origin))
		);
	}

	add({ group, origin }: Held): void {
		this.#groups.set(group.id, [
			...(this.#groups.get(group.id) ?? []),
			origin,
		]);
		this.#save();
	}

	/** The vault is open, so this is all there is. */
	replace(items: readonly Held[]): void {
		this.#loading = Promise.resolve();
		this.#groups.clear();
		for (const { group, origin } of items)
			this.#groups.set(group.id, [
				...(this.#groups.get(group.id) ?? []),
				origin,
			]);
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
