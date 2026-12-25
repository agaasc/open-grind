import { toast } from "svelte-sonner";

import { describeVaultError, reportKept } from "./describe";
import { loadReceivedAlbum, type ReceivedAlbum } from "./sources";
import { vault } from "./vault.svelte";

/** Keeps a received album, or one item of it, and says what came of it. */
export async function keepReceivedAlbum(
	album: ReceivedAlbum,
	only?: string,
): Promise<void> {
	try {
		// Face ID first, so that nothing is loaded for a no.
		await vault.unlock();
		const { group, sources } = await loadReceivedAlbum(album);
		reportKept(
			await vault.keep(
				group,
				only === undefined
					? sources
					: sources.filter(({ origin }) => origin === only),
			),
		);
	} catch (error) {
		console.error(error);
		toast.error(describeVaultError(error));
	}
}
