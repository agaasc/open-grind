import { extra } from "#lib/extras/extras.svelte.ts";
import { meetsLock } from "#lib/meets/meets.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { saveHealth } from "./health.svelte";

/**
 * Sex with someone without a name. It goes to the meets, which tell Health, or
 * to Health alone while the meets stay closed.
 */
export async function quickLog({
	condom,
	at,
}: {
	condom: boolean;
	at: number;
}): Promise<void> {
	if (extra("meets") && !meetsLock.open)
		await meetsLock
			.unlockIfSetUp()
			.catch((error: unknown) => console.warn(error));
	if (extra("meets") && meetsLock.open) {
		await privateHistory.saveMeeting({
			id: null,
			draft: {
				...{ at, people: [], unknownPeople: 1, what: ["sex"] },
				...{ protection: condom ? "condom" : "none", stars: 0 },
				...{ did: [], place: "", address: "", note: "" },
			},
		});
		return;
	}
	await saveHealth({ kind: "sex", at, meet: null, condom });
}
