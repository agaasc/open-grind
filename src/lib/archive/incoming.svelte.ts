import { goto } from "$app/navigation";
import { listen } from "@tauri-apps/api/event";
import { toast } from "svelte-sonner";

import { currentPlatform } from "#lib/platform/os.ts";
import { describeArchiveError } from "./describe";
import { type Incoming, nativeArchive } from "./native";

/** A file that was picked or shared, until its screen took it over. */
class IncomingFile {
	current = $state.raw<Incoming | null>(null);

	take(kind: Incoming["kind"]): Incoming | null {
		const file = this.current;
		if (file?.kind !== kind) return null;
		this.current = null;
		return file;
	}
}

export const incomingFile = new IncomingFile();

export const INCOMING_PAGES = {
	backup: "/settings/app/backup",
	favorites: "/settings/app/backup/favorites",
	chats: "/settings/app/backup/chats",
	hookbook: "/settings/app/backup/hookbook",
} as const satisfies Record<Incoming["kind"], string>;

async function openArrived(): Promise<void> {
	try {
		const file = await nativeArchive.arrived();
		if (file === null) return;
		incomingFile.current = file;
		// The page may be open already, then it has to begin anew.
		await goto("/settings");
		await goto(INCOMING_PAGES[file.kind]);
	} catch (error) {
		console.error(error);
		toast.error(describeArchiveError(error));
	}
}

/** Opens the right screen for a file that another app shared. */
export function watchArrivedFiles(): () => void {
	if (currentPlatform() !== "ios") return () => undefined;
	const listening = listen("archive-file-arrived", () => void openArrived());
	listening.catch((error: unknown) => console.error(error));
	void openArrived();
	return () => {
		void listening.then((stop) => stop()).catch(() => undefined);
	};
}
