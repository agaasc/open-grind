import type { Page } from "@playwright/test";

/** Answers the private history's native commands from memory. */
export async function installPrivateHistoryShim(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const records = new Map<string, string>();
		const code = "0110-ABCD-EFGH-JKMN-PQRS-TVWX";
		// What a test kept before it starts the app again.
		const kept = sessionStorage.getItem("journal");
		for (const [key, value] of JSON.parse(kept ?? "[]") as [
			string,
			string,
		][])
			records.set(key, value);
		Object.assign(window, {
			__keepJournal: () =>
				sessionStorage.setItem("journal", JSON.stringify([...records])),
		});
		let setUp = kept !== null;
		let unlocked = false;
		const face = { answers: "yes" as "yes" | "cancelled" | "keyLost" };
		Object.assign(window, { __faceId: face });
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					convertFileSrc: (path: string) => string;
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		internals.convertFileSrc = (path) => `http://ogmedia.localhost/${path}`;
		const others = internals.invoke;
		type Backup = {
			id: string;
			createdAt: number;
			size: number;
			own: boolean;
			hasMedia: boolean;
			held: { settings: string; records: [string, string][] };
		};
		let archiveReady = false;
		let folder: string | null = null;
		let joined = false;
		let favorites =
			(window as unknown as { __favorites?: string }).__favorites ?? null;
		let shared: string | null = null;
		const backups: Backup[] = [];
		const answer = (value: unknown) => Promise.resolve(value);
		const archive = (cmd: string, given: Record<string, string>) => {
			switch (cmd) {
				case "archive_state":
					return answer({
						...{ ready: archiveReady, folder },
						signedAs:
							(window as unknown as { __signedAs?: string })
								.__signedAs ?? null,
					});
				case "archive_folder_choose":
					folder = "Archive";
					return answer({ name: folder, needsCode: !joined });
				case "archive_folder_join":
					if (given.code !== code) return refuse("wrongCode");
					joined = true;
					archiveReady = true;
					return answer(null);
				case "archive_folder_forget":
					folder = null;
					return answer(null);
				case "archive_folder_settings":
					return answer(shared);
				case "archive_folder_save_settings":
					shared = given.settings!;
					return answer(null);
				case "archive_folder_sync":
					return answer(false);
				case "archive_favorites_load":
					return answer(favorites);
				case "archive_favorites_save":
					favorites = given.content!;
					return answer(null);
				case "archive_scan":
					return answer(code);
				case "archive_code":
					return answer(code);
				case "archive_backups":
					return answer(backups);
				case "archive_backup_sizes":
					return answer({
						...{ chats: 41_000_000, chatMedia: 610_000_000 },
						...{ oldChats: 0, profiles: 180_000_000 },
						vault: 240_000_000,
					});
				case "archive_backup_create": {
					Object.assign(window, { __backupAsked: given });
					archiveReady = true;
					const backup = {
						...{ id: String(backups.length + 1), own: true },
						...{ createdAt: Date.now(), size: 3_200_000 },
						hasMedia: false,
						held: {
							settings: given.settings!,
							records: [...records],
						},
					};
					backups.unshift(backup);
					return answer(backup);
				}
				case "archive_arrived_take":
				case "archive_incoming_discard":
					return answer(null);
				case "archive_hookbook_read":
					return answer(
						(window as unknown as { __hookbook: unknown })
							.__hookbook,
					);
				case "archive_hookbook_media":
					return answer({ kind: "photo", width: 96, height: 96 });
				case "archive_file_import": {
					const kind = (window as unknown as { __incoming?: string })
						.__incoming;
					if (kind !== undefined)
						return answer({ id: "file", kind, own: true });
					const other = {
						...{ id: "other", own: false, hasMedia: true },
						...{ createdAt: 1766650000000, size: 124_000_000 },
						held: { settings: "{}", records: [] },
					};
					backups.push(other);
					return answer({ id: "other", kind: "backup", own: false });
				}
				case "archive_backup_restore": {
					const { held, own } = backups.find(
						({ id }) => id === given.id,
					)!;
					if (!own && given.code !== code) return refuse("wrongCode");
					for (const [key, value] of held.records)
						records.set(key, value);
					return answer({
						...{ settings: held.settings, records: true },
						...{ chats: 312, chatMedia: 1204, missing: 0 },
					});
				}
				case "old_chats_load":
					return answer(new TextEncoder().encode("[]").buffer);
				case "archive_backup_export":
					return answer(true);
				case "archive_backup_delete":
					backups.splice(
						backups.findIndex(({ id }) => id === given.id),
						1,
					);
					return answer(null);
				default:
					return undefined;
			}
		};
		const refuse = (kind: string) => Promise.reject(kind);
		const all = () =>
			new TextEncoder().encode(`[${[...records.values()].join(",")}]`)
				.buffer;
		internals.invoke = (cmd, args) => {
			const given = (args ?? {}) as Record<string, string>;
			const archived = archive(cmd, given);
			if (archived !== undefined) return archived;
			if (cmd === "local_notice_schedule") {
				Object.assign(window, {
					__reminders: (args as { notices: unknown }).notices,
				});
				return Promise.resolve(null);
			}
			if (cmd === "local_notice_permission") return Promise.resolve(true);
			if (!cmd.startsWith("private_history_")) return others(cmd, args);
			const asksFace = ["set_up", "unlock", "confirm", "code"].some(
				(name) => cmd === `private_history_${name}`,
			);
			if (asksFace && face.answers !== "yes") return refuse(face.answers);
			switch (cmd.slice("private_history_".length)) {
				case "state":
					return Promise.resolve({
						available: true,
						setUp,
						unlocked,
					});
				case "set_up":
					setUp = true;
					unlocked = true;
					return Promise.resolve(code);
				case "stay":
					if (given.on) sessionStorage.setItem("staying", "1");
					else sessionStorage.removeItem("staying");
					return Promise.resolve(null);
				case "reopen":
					if (sessionStorage.getItem("staying") === null)
						return refuse("locked");
					unlocked = true;
					return Promise.resolve(all());
				case "reload":
				case "unlock":
					unlocked = true;
					return Promise.resolve(all());
				case "recover":
					if (given.code !== code) return refuse("wrongCode");
					face.answers = "yes";
					unlocked = true;
					return Promise.resolve(all());
				case "lock":
					unlocked = false;
					return Promise.resolve(null);
				case "code":
					return Promise.resolve(code);
				case "write":
					if (!unlocked) return refuse("locked");
					records.set(given.record!, given.content!);
					return Promise.resolve(null);
				case "remove":
					records.delete(given.record!);
					return Promise.resolve(null);
				case "media_add":
					return Promise.resolve({
						kind: "photo",
						width: 96,
						height: 96,
					});
				case "erase":
					records.clear();
					setUp = false;
					unlocked = false;
					return Promise.resolve(null);
				default:
					return Promise.resolve(null);
			}
		};
	});
}
