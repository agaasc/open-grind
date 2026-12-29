import type { Plan, PrivateSettings } from "#lib/private-history/model.ts";
import { askAt, remindAt } from "./plans.ts";

/** One that iOS shows at its time, also while the app is closed. */
export type Reminder = {
	/** The same for a changed plan, so that it takes the place of the old. */
	id: string;
	at: number;
	kind: "before" | "after";
	plan: Plan;
	/** His own words in place of names and places. */
	text: string | null;
};

/** iOS keeps no more than 64 of them for one app. */
const MOST = 40;

/** All that are still to come, the soonest first. */
export function remindersFor({
	plans,
	settings,
	now,
}: {
	plans: readonly Plan[];
	settings: Pick<
		PrivateSettings,
		"remind" | "remindBefore" | "remindOwnText" | "remindText" | "askIfMet"
	>;
	now: number;
}): Reminder[] {
	const general = settings.remindOwnText ? settings.remindText.trim() : "";
	return plans
		.filter(({ outcome }) => outcome === null)
		.flatMap((plan): Reminder[] => {
			const text = plan.remindText ?? (general || null);
			const before = remindAt(plan, {
				remind: settings.remind,
				before: settings.remindBefore,
			});
			const after = settings.askIfMet ? askAt(plan) : null;
			return [
				...(before === null
					? []
					: [
							{
								id: `${plan.id}:before`,
								at: before,
								kind: "before" as const,
								plan,
								text,
							},
						]),
				...(after === null
					? []
					: [
							{
								id: `${plan.id}:after`,
								at: after,
								kind: "after" as const,
								plan,
								text,
							},
						]),
			];
		})
		.filter(({ at }) => at > now)
		.sort((a, b) => a.at - b.at)
		.slice(0, MOST);
}

/** Those whose time came while the meet is still ahead. */
export const dueNow = ({
	plans,
	settings,
	now,
}: Parameters<typeof remindersFor>[0]): Plan[] =>
	plans.filter((plan) => {
		const at = remindAt(plan, {
			remind: settings.remind,
			before: settings.remindBefore,
		});
		return (
			plan.outcome === null &&
			plan.time === "time" &&
			at !== null &&
			at <= now &&
			(plan.at ?? 0) > now
		);
	});
