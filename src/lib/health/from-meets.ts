import type { Meeting, Plan } from "#lib/private-history/model.ts";
import { meetOf } from "#lib/meets/plans.ts";
import { isStay } from "#lib/meets/stays.ts";
import type { Change } from "./health.svelte";
import type { Planned, Sex, WithId } from "./model";
import { DAY } from "./rules";

/** Older ones start no clock any more. */
const BACK = 5 * DAY;
const PLANS_BACK = 4 * DAY;
const MEET = "sex-of:";

/**
 * What the reminders need to know of the meets, because those can be read only
 * while they are unlocked. Only ids and times, never who it was.
 */
export function changesFromMeets({
	meetings,
	plans,
	sex,
	planned,
	prep,
	now,
}: {
	meetings: readonly Meeting[];
	plans: readonly Plan[];
	sex: readonly WithId<Sex>[];
	planned: readonly WithId<Planned>[];
	/** The medicine for PrEP on demand, which is offered for bareback. */
	prep: string | null;
	now: number;
}): Change[] {
	const changes: Change[] = [];
	const bareback = new Map(
		meetings
			.filter(
				({ what, protection, at }) =>
					what.includes("sex") &&
					protection === "none" &&
					at > now - BACK,
			)
			.map(({ id, at }) => [id, at]),
	);
	const known = new Map(sex.map((one) => [one.id, one]));
	for (const [meet, at] of bareback)
		if (known.get(`${MEET}${meet}`)?.at !== at)
			changes.push({
				id: `${MEET}${meet}`,
				item: { kind: "sex", at, meet },
			});
	for (const { id, meet, at } of sex)
		if (meet !== null && at > now - BACK && !bareback.has(meet))
			changes.push({ id, item: null });

	const open = new Map(
		plans
			.filter(
				({ at, time, outcome }) =>
					outcome === null &&
					time === "time" &&
					at !== null &&
					at > now - PLANS_BACK,
			)
			.map((plan) => [plan.id, plan]),
	);
	const kept = new Map(planned.map((one) => [one.id, one]));
	for (const plan of open.values()) {
		const at = plan.at!;
		const isBare = meetOf(plan).protection === "none";
		// That he arrives is not sex yet, each time is logged by itself.
		const bareback = isBare && !isStay(plan);
		const old = kept.get(plan.id);
		if (old?.at === at && old.bareback === bareback) continue;
		changes.push({
			id: plan.id,
			item: {
				...{ kind: "planned", at, bareback },
				// What he chose for this one stays when it is moved.
				prep: old ? old.prep : isBare ? prep : null,
				helper: old?.helper ?? null,
			},
		});
	}
	for (const { id } of planned)
		if (!open.has(id)) changes.push({ id, item: null });
	return changes;
}
