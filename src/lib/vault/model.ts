import z from "zod";

import type { AlbumExpirationType } from "#lib/model/messaging/albums.ts";

const groupSchema = z.object({
	id: z.string(),
	source: z.enum(["mine", "received"]),
	/** The name of the album, null for profile photos or without a name. */
	title: z.string().nullable().catch(null),
	profilePhotos: z.boolean().default(false),
	/** Who sent it. */
	person: z.string().nullable().catch(null),
	profileId: z.number().nullable().catch(null),
});
/** What was saved together: one album, or the profile photos. */
export type VaultGroup = z.infer<typeof groupSchema>;

/** What he added himself. */
export const OWN_GROUP: VaultGroup = {
	...{ id: "own", source: "mine", title: null, profilePhotos: false },
	...{ person: null, profileId: null },
};

export const vaultItemSchema = z.object({
	kind: z.literal("photo"),
	id: z.string(),
	updatedAt: z.number(),
	savedAt: z.number(),
	/** The same id once more, which is how native code finds the file. */
	media: z.array(z.object({ id: z.string() })),
	type: z.enum(["photo", "video"]),
	width: z.number().nullable().catch(null),
	height: z.number().nullable().catch(null),
	size: z.number().catch(0),
	/** What Grindr calls it, so that nothing is saved twice. */
	origin: z.string(),
	order: z.number().catch(0),
	group: groupSchema,
});
export type VaultItem = z.infer<typeof vaultItemSchema>;

/** Whoever shared the album set a limit. */
export class AlbumLimitedError extends Error {
	constructor(readonly limit: Exclude<AlbumExpirationType, "INDEFINITE">) {
		super(`The album is shared with a limit: ${limit}`);
	}
}

/** One photo or video that can be fetched. */
export type VaultSource = {
	origin: string;
	url: string;
	video: boolean;
	/** On this device already, with the chats of this account. */
	saved?: { account: number; message: string };
};

export const recordOf = (id: string) => `photo:${id}`;

/** A record that this version can not read is left alone and not shown. */
export function readVaultItems(records: unknown): VaultItem[] {
	return z
		.array(z.unknown())
		.parse(records)
		.flatMap((record) => {
			const item = vaultItemSchema.safeParse(record);
			return item.success ? [item.data] : [];
		});
}

export type FilledGroup = VaultGroup & {
	items: VaultItem[];
	savedAt: number;
};

/** The group that was added to last comes first. */
export function groupItems(items: readonly VaultItem[]): FilledGroup[] {
	const groups = new Map<string, FilledGroup>();
	for (const item of items) {
		const group = groups.get(item.group.id);
		if (group === undefined) {
			groups.set(item.group.id, {
				...{ ...item.group, items: [item] },
				savedAt: item.savedAt,
			});
			continue;
		}
		group.items.push(item);
		if (item.savedAt >= group.savedAt) {
			// The newest name wins, albums and people get renamed.
			Object.assign(group, item.group, { savedAt: item.savedAt });
		}
	}
	for (const { items: held } of groups.values())
		held.sort((a, b) => a.order - b.order || a.savedAt - b.savedAt);
	return [...groups.values()].sort((a, b) => b.savedAt - a.savedAt);
}

export const sizeOf = (items: readonly VaultItem[]) =>
	items.reduce((sum, { size }) => sum + size, 0);
