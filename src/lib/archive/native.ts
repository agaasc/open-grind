import z from "zod";

import { hookbookSchema } from "#lib/hookbook/model.ts";
import { addedMediaSchema, call } from "#lib/private-history/store.ts";

const backupSchema = z.object({
	id: z.string(),
	createdAt: z.number(),
	size: z.number(),
	own: z.boolean(),
	hasMedia: z.boolean(),
});
export type Backup = z.infer<typeof backupSchema>;

const incomingSchema = z.object({
	id: z.string(),
	kind: z.enum(["backup", "favorites", "hookbook", "chats"]),
	own: z.boolean(),
});
/** A file from outside that is copied in and not used yet. */
export type Incoming = z.infer<typeof incomingSchema>;

const stateSchema = z.object({
	ready: z.boolean(),
	folder: z.string().nullable(),
	/** Another name the app is signed for, so iOS hands over no folder. */
	signedAs: z.string().nullable().default(null),
});

const restoredSchema = z.object({
	settings: z.string().nullable(),
	records: z.boolean(),
	vault: z.boolean().default(false),
	chats: z.number().default(0),
	/** Their photos, videos and voices. */
	chatMedia: z.number().default(0),
	/** Parts that could not be read. */
	missing: z.number().default(0),
	profiles: z.number().default(0),
});

const sizesSchema = z.object({
	chats: z.number(),
	chatMedia: z.number(),
	oldChats: z.number(),
	profiles: z.number(),
	vault: z.number(),
});

/** Everything here is sealed and opened outside the page. */
/** `chat` is where it lies when it was saved with a chat. */
export type SharedPhoto = { id: string; chat: [number, string] | null };

export const nativeArchive = {
	state: async () => stateSchema.parse(await call("archive_state")),
	code: async () => z.string().parse(await call("archive_code")),
	backups: async () =>
		z.array(backupSchema).parse(await call("archive_backups")),
	create: async (options: {
		settings: string | null;
		/** False for one without the journal. */
		records?: boolean;
		media: boolean;
		vault: boolean;
		extras: {
			chats: boolean;
			chatMedia: boolean;
			oldChats: boolean;
			profiles: boolean;
			names: [number, string][];
		};
	}) => backupSchema.parse(await call("archive_backup_create", options)),
	sizes: async () => sizesSchema.parse(await call("archive_backup_sizes")),
	remove: (id: string) => call<null>("archive_backup_delete", { id }),
	restore: async (options: {
		id: string;
		code: string | null;
		media: boolean;
		/** The one whose chats are cached here, for its own chats. */
		account: number | null;
	}) => restoredSchema.parse(await call("archive_backup_restore", options)),
	/** Any file of this app. Null when the person closed the sheet. */
	importFile: async () =>
		incomingSchema.nullable().parse(await call("archive_file_import")),
	openFavorites: async (options: { id: string; code: string | null }) =>
		z.string().parse(await call("archive_favorites_open", options)),
	exportFavorites: async (options: { content: string; name: string }) =>
		z.boolean().parse(await call("archive_favorites_export", options)),
	/** False when the person closed the sheet. */
	exportChats: async (options: {
		account: number;
		owner: string;
		name: string;
		media: boolean;
		/** Chats that were brought here before, not those of the cache. */
		old: boolean;
	}) => z.boolean().parse(await call("archive_chats_export", options)),
	importChats: async (options: { id: string; code: string | null }) =>
		z.number().parse(await call("archive_chats_import", options)),
	/** A file that another app shared, once. */
	arrived: async () =>
		incomingSchema.nullable().parse(await call("archive_arrived_take")),
	discard: (id: string) => call<null>("archive_incoming_discard", { id }),
	readHookbook: async (id: string) =>
		hookbookSchema.parse(await call("archive_hookbook_read", { id })),
	addHookbookMedia: async (options: {
		id: string;
		asset: string;
		media: string;
	}) => addedMediaSchema.parse(await call("archive_hookbook_media", options)),
	loadFavorites: async () =>
		z
			.string()
			.nullable()
			.parse(await call("archive_favorites_load")),
	saveFavorites: (content: string) =>
		call<null>("archive_favorites_save", { content }),
	/** Null when the person closed the sheet. */
	chooseFolder: async () =>
		z
			.object({ name: z.string(), needsCode: z.boolean() })
			.nullable()
			.parse(await call("archive_folder_choose")),
	joinFolder: (code: string) => call<null>("archive_folder_join", { code }),
	forgetFolder: () => call<null>("archive_folder_forget"),
	folderSettings: async () =>
		z
			.string()
			.nullable()
			.parse(await call("archive_folder_settings")),
	saveFolderSettings: (settings: string) =>
		call<null>("archive_folder_save_settings", { settings }),
	/** Answers whether this device has anything new. */
	syncFolder: async (media: boolean) =>
		z.boolean().parse(await call("archive_folder_sync", { media })),
	/** Only while the photo vault is open. */
	syncVault: async () =>
		z.boolean().parse(await call("archive_folder_sync_vault")),
	/** Parts of the list, each a JSON text. */
	readPeople: async (onlyNew: boolean) =>
		z
			.array(z.tuple([z.number(), z.string()]))
			.parse(await call("archive_people_read", { onlyNew })),
	writePeople: (parts: [number, string][]) =>
		call<null>("archive_people_write", { parts }),
	/** Answers which of them are in the folder now. */
	sharePhotos: async (photos: SharedPhoto[]) =>
		z
			.array(z.string())
			.parse(await call("archive_people_photos", { photos })),
	/** Null when the person closed the camera. */
	scan: async () =>
		z
			.string()
			.nullable()
			.parse(await call("archive_scan")),
	export: async (options: { id: string; name: string }) =>
		z.boolean().parse(await call("archive_backup_export", options)),
};
