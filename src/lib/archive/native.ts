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

const restoredSchema = z.object({
	settings: z.string().nullable(),
	records: z.boolean(),
});

/** Everything here is sealed and opened outside the page. */
export const nativeArchive = {
	ready: async () =>
		z.object({ ready: z.boolean() }).parse(await call("archive_state"))
			.ready,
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
	export: async (options: { id: string; name: string }) =>
		z.boolean().parse(await call("archive_backup_export", options)),
};
