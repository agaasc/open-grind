import type { Person } from "#lib/private-history/model.ts";
import type { Learned } from "./fill.ts";

/**
 * What a meet told about him, asked for after the editor is gone. It has a
 * place of its own, as what opened the editor may be gone with it.
 */
class FillOffer {
	current = $state.raw<{ person: Person; learned: Learned[] } | null>(null);
}
export const fillOffer = new FillOffer();
