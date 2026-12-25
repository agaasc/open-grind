import type { Incoming } from "./native";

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
} as const satisfies Record<Incoming["kind"], string>;
