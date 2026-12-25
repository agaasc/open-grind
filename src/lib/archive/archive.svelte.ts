import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { vault, vaultSettings } from "#lib/vault/vault.svelte.ts";
import { type Backup, nativeArchive } from "./native";
import { adoptSettings, ownSettings, readStamped } from "./settings";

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
		await nativeArchive.create({
			settings: JSON.stringify(ownSettings()),
			media,
			vault: vaultSettings().backup,
		});
		await this.load();
		return first;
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
	}): Promise<void> {
		const {
			settings,
			records,
			vault: photos,
		} = await nativeArchive.restore({
			...{ id, code, media: true },
		});
		if (settings !== null) await adoptSettings(readStamped(settings));
		await privateHistory.renew({ changed: records });
		if (photos) await vault.renew();
		await this.load();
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
