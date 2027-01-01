import { invoke } from "@tauri-apps/api/core";
import { untrack } from "svelte";
import z from "zod";

import { formatClockTime, formatInteger } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import { currentPlatform } from "#lib/platform/os.ts";
import { getNow } from "#lib/util/now.ts";
import { sendsReminders } from "#lib/mymeets/reminders.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import { addDays, dailyDoses } from "./doses";
import { startsAt } from "./bottoming";
import { stepNotices } from "./bottoming.svelte";
import { changesFromMeets } from "./from-meets";
import {
	changeHealth,
	changesFor,
	healthItems,
	healthTab,
	leftOf,
	lowOn,
	medicineById,
	medicineFor,
	medicines,
	nextTestDay,
	openCourse,
	openDoxy,
	ownHealthSettings,
	plannedMeets,
} from "./health.svelte";
import { DOXY, type Waiting, waitingFor } from "./notices";
import { HOUR } from "./rules";

const usable = () => !__DEMO__ && currentPlatform() === "ios";
const DAYS_AHEAD = 21;

let alarms = $state(false);

/** Asks iOS, once each, when he has a medicine that rings. */
export async function allowHealthReminders(): Promise<void> {
	if (!usable()) return;
	await invoke("local_notice_permission").catch(console.error);
	alarms = await invoke<boolean>("health_alarm_permission").catch(
		() => false,
	);
}

const answersSchema = z.array(
	z.object({ group: z.string(), action: z.string(), at: z.number() }),
);

/** What he tapped while the app was closed. */
export async function readHealthAnswers(): Promise<void> {
	if (!usable()) return;
	const answers = answersSchema
		.catch([])
		.parse(await invoke("health_answers"));
	if (answers.length === 0) return;
	for (const { group, action, at } of answers) {
		if (action === "later") healthTab.moving = group;
		else if (action === "taken" || action === "skip")
			// One after the other: the second may need what the first changed.
			await changeHealth(changesFor({ group, answer: action, at }));
	}
	await invoke("health_answers_done", { count: answers.length });
}

/** All that is still to come, from what is known on this device. */
export function healthWaiting(now: number): Waiting[] {
	const from = now - 12 * HOUR;
	return waitingFor({
		daily: dailyDoses({
			...{ medicines: medicines(), doses: healthItems("dose") },
			...{ from, to: addDays(now, DAYS_AHEAD) },
		}).filter(({ state }) => state === "open"),
		doxy: openDoxy(now),
		onDemand: openCourse(now),
		meets: plannedMeets(now)
			.map(({ id, at, prep, helper }) => {
				const taken = (start: string) =>
					healthItems("dose").some(
						(dose) => dose.id === `${start}${id}`,
					);
				const ready = healthItems("prep").find(
					({ plan }) => plan === id,
				);
				return {
					...{ id, at: ready ? startsAt(ready) : at },
					prep:
						prep === null || taken("before:")
							? null
							: medicineById(prep),
					helper:
						helper === null || taken("helper:")
							? null
							: medicineById(helper),
				};
			})
			.slice(0, 5),
		nextTest: nextTestDay(),
		vaccines: healthItems("vaccine").flatMap(({ id, next, remind }) =>
			next !== null && remind ? [{ id, at: next }] : [],
		),
		low: medicines().flatMap((medicine) => {
			const at = lowOn(medicine, now);
			return at === null ? [] : [{ medicine, at }];
		}),
		steps: stepNotices(now),
		settings: ownHealthSettings(),
		...{ alarms, now },
	});
}

/** Nothing of what it is on the locked screen, that is on the button. */
function wordsFor(one: Waiting) {
	const { lockedText, nameOnButton, snoozeMinutes } = ownHealthSettings();
	const { medicine, pills, group } = one;
	if (one.words) return { ...one.words, buttons: null };
	if (one.kind !== "dose" || medicine === null)
		return {
			title: t("added.health.notice.other"),
			...{ body: "", buttons: null },
		};
	const left = leftOf(medicine);
	const name = nameOnButton ? medicine.name : null;
	return {
		title: lockedText.trim() || t("added.health.notice.pill"),
		body: formatClockTime(one.times[0] ?? one.alarmAt ?? 0),
		buttons: {
			taken:
				name === null
					? t("added.health.taken")
					: left === null
						? t("added.health.notice.took", { name })
						: t("added.health.notice.tookLeft", {
								...{
									name,
									left: formatInteger(
										Math.max(0, left - pills),
									),
								},
							}),
			snooze: t("added.health.notice.snooze", { count: snoozeMinutes }),
			later: one.canMove ? t("added.health.later") : null,
			skip: group.startsWith(DOXY)
				? t("added.health.notNeeded")
				: t("added.health.skip"),
			quiet: t("added.health.notice.quiet"),
			snoozeMinutes,
		},
	};
}

let last: string | null = null;
let work: Promise<void> = Promise.resolve();

function hand(waiting: readonly Waiting[]): void {
	const doses = waiting.map((one) => ({
		...{ group: one.group, times: one.times, loudLast: one.loudLast },
		...{ alarmAt: one.alarmAt, ...wordsFor(one) },
	}));
	const state = JSON.stringify(doses);
	if (state === last) return;
	last = state;
	work = work
		.then(() => invoke<void>("health_notices_replace", { doses }))
		.catch((error: unknown) => {
			last = null;
			console.error("Could not set the reminders for pills", error);
		});
}

/** Only while the meets are open, there is nothing to read otherwise. */
export function followMeets(): () => void {
	return $effect.root(() => {
		$effect(() => {
			if (!privateHistory.loaded || !extra("meets")) return;
			const { meetings, plans } = privateHistory;
			const changes = changesFromMeets({
				...{ meetings, plans },
				...untrack(() => ({
					sex: healthItems("sex"),
					planned: healthItems("planned"),
					preps: healthItems("prep"),
					prep: medicineFor("prepOnDemand")?.id ?? null,
				})),
				now: Date.now(),
			});
			untrack(() => changeHealth(changes)).catch((error: unknown) =>
				console.error(error),
			);
		});
	});
}

/** Keeps iOS in step with what he takes, from the start of the app on. */
export function keepHealthReminders(): () => void {
	if (!usable()) return () => undefined;
	const read = () => {
		if (document.visibilityState !== "visible") return;
		readHealthAnswers().catch((error: unknown) => console.error(error));
		seen += 1;
	};
	let seen = $state(0);
	const stop = $effect.root(() => {
		$effect(() => {
			// Coming back fills up what went by meanwhile.
			void seen;
			if (!sendsReminders()) {
				hand([]);
				return;
			}
			const waiting = healthWaiting(untrack(getNow));
			if (medicines().some(({ times }) => times.length > 0) && !asked) {
				asked = true;
				untrack(() => void allowHealthReminders());
			}
			hand(waiting);
		});
	});
	read();
	document.addEventListener("visibilitychange", read);
	return () => {
		stop();
		document.removeEventListener("visibilitychange", read);
	};
}
let asked = false;
