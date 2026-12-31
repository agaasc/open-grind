import { invoke } from "@tauri-apps/api/core";
import { untrack } from "svelte";
import { toast } from "svelte-sonner";

import { formatClockTime } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import { currentPlatform } from "#lib/platform/os.ts";
import { privateMediaUrl } from "#lib/private-history/media.ts";
import { faceOf } from "#lib/private-history/face.svelte.ts";
import { sendsReminders } from "#lib/mymeets/reminders.svelte.ts";
import type { Plan } from "#lib/private-history/model.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { pictureOf } from "#lib/push/local-notices.ts";
import { getNow } from "#lib/util/now.ts";
import { planNames, planWhen } from "./plan-text.svelte.ts";
import { isStay } from "./stays.ts";
import { dueNow, type Reminder, remindersFor } from "./reminders.ts";

const HOUR = 60 * 60_000;

const usable = () => __DEMO__ || currentPlatform() === "ios";

/** What the phone says, without a word of him where he wants it so. */
export function wordsOf({ kind, plan, text, at }: Reminder): {
	title: string;
	body: string;
} {
	const name = planNames(plan);
	if (kind === "log")
		return {
			title: t("added.meets.stay.askLog"),
			body: text ?? name,
		};
	if (text !== null) return { title: text, body: "" };
	if (kind === "after")
		return {
			title: t(
				isStay(plan) ? "added.meets.stay.how" : "added.meets.ask.title",
				{ name },
			),
			body: planWhen(plan, at),
		};
	if (plan.time !== "time" || plan.at === null)
		return { title: name, body: joined([planWhen(plan, at), plan.place]) };
	const hours = Math.round(((plan.at - at) / HOUR) * 2) / 2;
	return {
		title: t("added.meets.remind.at", {
			name,
			time: formatClockTime(plan.at),
		}),
		body: joined([
			plan.place,
			hours === 0.5
				? t("added.meets.remind.inHalf")
				: hours <= 2
					? t("added.meets.remind.inHours", { count: hours })
					: planWhen(plan, at),
		]),
	};
}
const joined = (parts: readonly string[]) =>
	parts.filter((part) => part !== "").join(", ");

/** The one he set in the journal or for the profile, else that of Grindr. */
async function pictureFor({ people }: Plan): Promise<string | null> {
	const person = privateHistory.personById(people[0] ?? "");
	if (person === null) return null;
	return pictureOf({
		profileId: person.profileId ?? undefined,
		mediaHash: faceOf({ person }).photo,
		own:
			person.picture === null
				? null
				: privateMediaUrl({ id: person.picture, small: true }),
	});
}

const signed = ({ id, at, plan, text }: Reminder) =>
	JSON.stringify([id, at, text, planNames(plan), plan.place, plan.at]);

let last: string | null = null;
let work: Promise<void> = Promise.resolve();

async function hand(reminders: readonly Reminder[]): Promise<void> {
	const notices = await Promise.all(
		reminders.map(async (reminder) => ({
			...{ id: reminder.id, at: reminder.at, ...wordsOf(reminder) },
			// With words of his own nothing may tell who it is.
			picture:
				reminder.text === null ? await pictureFor(reminder.plan) : null,
		})),
	);
	await invoke("local_notice_schedule", { notices });
}

/** iOS keeps them outside the journal, so they go when that is deleted. */
export function keepReminders(): () => void {
	if (!usable()) return () => undefined;
	return $effect.root(() => {
		$effect(() => {
			const { phase, loaded, plans, settings } = privateHistory;
			const { meetings } = privateHistory;
			if (phase === "new" && last !== null) return give([], "");
			if (!loaded) return;
			const reminders = sendsReminders()
				? remindersFor({
						...{ plans, meetings, settings },
						now: untrack(getNow),
					})
				: [];
			give(reminders, reminders.map(signed).join());
		});
	});
}

function give(reminders: readonly Reminder[], state: string): void {
	if (state === last) return;
	last = state;
	work = work
		.then(() => hand(reminders))
		.catch((error: unknown) => {
			last = null;
			console.error("Could not set the reminders", error);
		});
}

/** Asks iOS once, when the first one is wanted. */
export async function allowReminders(): Promise<boolean> {
	if (!usable()) return false;
	try {
		return await invoke<boolean>("local_notice_permission");
	} catch (error) {
		console.error(error);
		return false;
	}
}

const shown = new Set<string>();
/** Without the permission the app says it itself, once it is opened. */
export async function remindHere(onshow: (plan: Plan) => void): Promise<void> {
	const { open, plans, settings } = privateHistory;
	if (!open || !sendsReminders()) return;
	const due = dueNow({ plans, settings, now: Date.now() }).filter(
		({ id }) => !shown.has(id),
	);
	if (due.length === 0 || (await allowReminders())) return;
	for (const plan of due) {
		shown.add(plan.id);
		const text =
			plan.remindText ??
			(settings.remindOwnText ? settings.remindText : "");
		toast(text || `${planNames(plan)}, ${planWhen(plan)}`, {
			description: text ? undefined : plan.place,
			action: {
				label: t("added.meets.remind.show"),
				onClick: () => onshow(plan),
			},
		});
	}
}
