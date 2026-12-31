import { isMyMeets } from "#lib/mymeets/here.ts";

/** On a wide screen someone opens beside the list, and not over it. */
class Beside {
	/** Whether there is a place for him beside the list now. */
	room = $state(false);
	/** Whom he tapped, null for the one he met last. */
	chosen = $state<string | null>(null);
	/** Who is there now. */
	shown = $state<string | null>(null);

	/** Whether this link of the list opens beside it. */
	takes({ href, id }: { href: string; id: string | undefined }): boolean {
		return (
			this.room &&
			id !== undefined &&
			(isMyMeets || href === `/settings/history/${id}`)
		);
	}
}

export const beside = new Beside();
