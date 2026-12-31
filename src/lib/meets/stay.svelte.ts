import type { Meeting, MeetingKind } from "#lib/private-history/model.ts";
import type {
	MeetingDraft,
	PlanDraft,
} from "#lib/private-history/private-history-state.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { meetOf } from "./plans.ts";
import { sessionsOf, type Stay, staysOf } from "./stays.ts";

const all = $derived(staysOf(privateHistory.plans));
/** Every stay of the journal, the last first. */
export const stays = (): readonly Stay[] => all;

export const staysWith = (personId: string): Stay[] =>
	all.filter(({ people }) => people.includes(personId));

/** Newest first. */
export const loggedIn = (stay: Stay): Meeting[] =>
	sessionsOf(stay, privateHistory.meetings);

/** All that goes without saying, so that two taps are enough. */
export function beginSession(
	stay: Stay,
	{ kind, at }: { kind: Exclude<MeetingKind, "hi">; at: number },
): Partial<MeetingDraft> {
	const { did: _, protection, ...known } = meetOf(stay);
	const before = loggedIn(stay).find(({ what }) => what.includes("sex"));
	const used =
		before?.protection ??
		protection ??
		privateHistory.settings.startProtection;
	return {
		...known,
		...{ what: [kind], at, protection: kind === "sex" ? used : null },
	};
}

export async function changeStay(
	stay: Stay,
	change: Partial<PlanDraft>,
): Promise<void> {
	const { kind, v, id, createdAt, updatedAt, ...draft } = stay;
	void [kind, v, createdAt, updatedAt];
	await privateHistory.savePlan({ id, draft: { ...draft, ...change } });
}
