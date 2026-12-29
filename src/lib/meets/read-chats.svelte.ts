import { readPerson } from "#lib/chat-details/chat-details.svelte.ts";
import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import { prospects } from "./people.svelte.ts";

/** More would keep the phone busy for people from long ago. */
const MOST = 80;

let reading = false;

/** What the prospects wrote, on this phone and only what is new in it. */
export async function readProspects(): Promise<void> {
	const cache = chatCache();
	if (reading || cache === null || !extra("chatDetails")) return;
	reading = true;
	try {
		for (const { profileId } of prospects().slice(0, MOST))
			if (profileId !== null)
				await readPerson({
					profileId,
					ourProfileId: cache.ourProfileId,
				});
	} finally {
		reading = false;
	}
}
