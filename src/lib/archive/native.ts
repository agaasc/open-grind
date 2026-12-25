import z from "zod";

import { call } from "#lib/private-history/store.ts";

const backupSchema = z.object({
	id: z.string(),
	createdAt: z.number(),
	size: z.number(),
	own: z.boolean(),
	hasMedia: z.boolean(),
});
export type Backup = z.infer<typeof backupSchema>;

const stateSchema = z.object({
	ready: z.boolean(),
	folder: z.string().nullable(),
});

const restoredSchema = z.object({
	settings: z.string().nullable(),
	records: z.boolean(),
});

/** Everything here is sealed and opened outside the page. */
export const nativeArchive = {
	state: async () => stateSchema.parse(await call("archive_state")),
	code: async () => z.string().parse(await call("archive_code")),
	backups: async () =>
		z.array(backupSchema).parse(await call("archive_backups")),
	create: async (options: { settings: string; media: boolean }) =>
		backupSchema.parse(await call("archive_backup_create", options)),
	remove: (id: string) => call<null>("archive_backup_delete", { id }),
	restore: async (options: {
		id: string;
		code: string | null;
		media: boolean;
	}) => restoredSchema.parse(await call("archive_backup_restore", options)),
	/** Null when the person closed the sheet. */
	import: async () =>
		backupSchema.nullable().parse(await call("archive_backup_import")),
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
	/** Null when the person closed the camera. */
	scan: async () =>
		z
			.string()
			.nullable()
			.parse(await call("archive_scan")),
	export: async (options: { id: string; name: string }) =>
		z.boolean().parse(await call("archive_backup_export", options)),
};
