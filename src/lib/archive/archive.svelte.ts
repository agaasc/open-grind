import { otherAccounts } from "#lib/accounts/accounts.ts";
import { signedInProfileId } from "#lib/api/current-session.ts";
import { getProfile } from "#lib/api/users/profiles.ts";
import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import { type BackupPart, chosenParts, settingsFor } from "./parts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { vault } from "#lib/vault/vault.svelte.ts";
import { type Backup, nativeArchive } from "./native";
import { adoptSettings, ownSettings, readStamped } from "./settings";

/** So that the chats say whose they were. Without a name they still open. */
async function accountNames(): Promise<[number, string][]> {
	try {
		const own = await signedInProfileId();
		const names = (await otherAccounts()).map(
			({ profileId, name }): [number, string] => [profileId, name ?? ""],
		);
		if (own === null) return names;
		return [[own, (await getProfile(own)).displayName ?? ""], ...names];
	} catch (error) {
		console.error(error);
		return [];
	}
}

/** Backup files on this device. */
class ArchiveState {
	ready = $state(false);
	backups = $state.raw<Backup[]>([]);

	async load(): Promise<void> {
		this.ready = (await nativeArchive.state()).ready;
		this.backups = await nativeArchive.backups();
	}

	/** Answers whether the recovery code is new and has to be shown. */
	async create({ media }: { media: boolean }): Promise<boolean> {
		const first = !this.ready;
		const chosen = chosenParts(preferencesSnapshot().backupLeavesOut);
		const settings = settingsFor({ settings: ownSettings(), chosen });
		await savedProfiles.flush();
		await nativeArchive.create({
			settings: settings === null ? null : JSON.stringify(settings),
			media,
			vault: chosen.has("vault"),
			extras: {
				chats: chosen.has("chats"),
				chatMedia: chosen.has("chatMedia"),
				oldChats: chosen.has("oldChats"),
				profiles: chosen.has("profiles"),
				names: chosen.has("chats") ? await accountNames() : [],
			},
		});
		await this.load();
		return first;
	}

	/** How much each part adds, in bytes. */
	async sizes(): Promise<Record<BackupPart, number>> {
		const own = ownSettings();
		const [settings, numbers] = (["settings", "numbers"] as const).map(
			(part) =>
				new TextEncoder().encode(
					JSON.stringify(
						settingsFor({
							settings: own,
							chosen: new Set([part]),
						}),
					),
				).length,
		);
		return {
			...(await nativeArchive.sizes()),
			...{ settings: settings ?? 0, numbers: numbers ?? 0 },
		};
	}

	async remove(id: string): Promise<void> {
		await nativeArchive.remove(id);
		await this.load();
	}

	async restore({
		id,
		code,
	}: {
		id: string;
		code: string | null;
	}): Promise<{ chats: number; chatMedia: number; missing: number }> {
		// Its chats go to those of the account in use, which lie in the cache.
		const cache = chatCache();
		const restore = () =>
			nativeArchive.restore({
				...{ id, code, media: true },
				account: cache?.ourProfileId ?? null,
			});
		const {
			settings,
			records,
			vault: photos,
			chats,
			chatMedia,
			missing,
			profiles,
		} = await (cache === null ? restore() : cache.during(restore));
		if (settings !== null) await adoptSettings(readStamped(settings));
		await privateHistory.renew({ changed: records });
		if (photos) await vault.renew();
		if (chats > 0) await oldChats.reload();
		if (profiles > 0) await savedProfiles.renew();
		await this.load();
		return { chats, chatMedia, missing };
	}

	export(backup: Backup): Promise<boolean> {
		return nativeArchive.export({
			id: backup.id,
			name: `Open Grind backup ${fileDate(backup.createdAt)}.ogbackup`,
		});
	}
}

export const archive = new ArchiveState();

/** Sorts well and is allowed in every file name. */
export function fileDate(at: number): string {
	const date = new Date(at);
	const two = (value: number) => String(value).padStart(2, "0");
	return [
		`${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`,
		`${two(date.getHours())}${two(date.getMinutes())}`,
	].join(" ");
}
