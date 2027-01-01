import { invoke } from "@tauri-apps/api/core";

import {
	preferencesSnapshot,
	setPreferences,
} from "#lib/app-data/preferences.svelte.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import {
	addDays,
	type DueDose,
	isDaily,
	openToday,
	pillsLeft,
	runsLow,
} from "./doses";
import { isAhead, type Line, linesOf, PREP_OF } from "./bottoming";
import { HealthLock } from "./lock.svelte";
import {
	type Assistant,
	ASSISTANT_ID,
	assistantOf,
	type Dose,
	doseId,
	type Health,
	type HealthItem,
	type HealthKind,
	type HealthSettings,
	healthSettings,
	type ItemOf,
	listHealth,
	type Medicine,
	type Prep,
	SETTINGS_ID,
	type TestDay,
	type WithId,
} from "./model";
import { BEFORE_MEET, DOXY, HELPER } from "./notices";
import {
	DAY,
	doxyClock,
	type DoxyClock,
	HOUR,
	nextTest,
	onDemandRest,
} from "./rules";

const all = (): Health => preferencesSnapshot().health ?? {};

export const healthItems = <K extends HealthKind>(kind: K) =>
	listHealth(all(), kind);

export const ownHealthSettings = (): HealthSettings => healthSettings(all());

export type Change = { id: string; item: HealthItem | null };

/** Together, so that a dose and what it means are never apart. */
export async function changeHealth(changes: readonly Change[]): Promise<void> {
	if (changes.length === 0) return;
	const next = { ...all() };
	const now = Date.now();
	for (const { id, item } of changes) {
		// Right after another one it still has to be the later word.
		next[id] = { item, at: Math.max(now, (next[id]?.at ?? 0) + 1) };
	}
	await setPreferences({ health: next });
}

export async function saveHealth(
	item: HealthItem,
	id: string = crypto.randomUUID(),
): Promise<string> {
	await changeHealth([{ id, item }]);
	return id;
}

export const removeHealth = (id: string): Promise<void> =>
	changeHealth([{ id, item: null }]);

export const updateHealthSettings = async (
	change: Partial<HealthSettings>,
): Promise<void> => {
	await saveHealth({ ...ownHealthSettings(), ...change }, SETTINGS_ID);
};

export const healthLock = new HealthLock({
	when: () => ownHealthSettings().lockWhen,
	confirm: async () => {
		if (!__DEMO__) await invoke("health_confirm");
	},
});

export const healthParts = ["today", "tests", "history"] as const;
export type HealthPart = (typeof healthParts)[number];

class HealthTab {
	shown = $state(false);
	part = $state<HealthPart>("today");
	/** "Later today" on a notification, which asks for a time. */
	moving = $state<string | null>(null);
	readonly scrollY: Record<HealthPart, number> = {
		...{ today: 0, tests: 0, history: 0 },
	};
}
export const healthTab = new HealthTab();

export const healthOn = (): boolean => extra("health");

export const medicines = (): WithId<Medicine>[] =>
	healthItems("medicine").sort(
		(a, b) => a.since - b.since || a.id.localeCompare(b.id),
	);
/** The one he uses for this, if he does. */
export const medicineFor = (use: Medicine["use"]): WithId<Medicine> | null =>
	medicines().find((one) => one.use === use && !one.paused) ?? null;
export const medicineById = (id: string): WithId<Medicine> | null =>
	medicines().find((one) => one.id === id) ?? null;

export const leftOf = (medicine: WithId<Medicine>): number | null =>
	pillsLeft({ medicine, doses: healthItems("dose") });
export const isLow = (medicine: WithId<Medicine>): boolean =>
	runsLow({ medicine, left: leftOf(medicine) });

/** Bareback that was, by hand, logged, or planned and past. */
export const barebackTimes = (now: number): number[] => [
	...healthItems("sex")
		.filter(({ condom }) => !condom)
		.map(({ at }) => at),
	...healthItems("planned")
		.filter(({ at, bareback }) => bareback && at <= now)
		.map(({ at }) => at),
];

export function openDoxy(
	now: number,
): { medicine: WithId<Medicine>; clock: DoxyClock } | null {
	const medicine = medicineFor("doxy");
	if (medicine === null) return null;
	const its = healthItems("dose").filter(
		(dose) => dose.medicine === medicine.id,
	);
	const times = (state: Dose["state"]) =>
		its.filter((dose) => dose.state === state).map(({ at }) => at);
	const dismissed = Math.max(...times("notNeeded"), -Infinity);
	const clock = doxyClock({
		sex: barebackTimes(now),
		doses: times("taken"),
		dismissed: dismissed === -Infinity ? null : dismissed,
		now,
	});
	return clock === null ? null : { medicine, clock };
}

export type Course = {
	medicine: WithId<Medicine>;
	started: number;
	sex: number[];
	/** Ids of what was taken or skipped. */
	done: Set<string>;
};

/** PrEP on demand between the first two pills and the last one. */
export function openCourse(now: number): Course | null {
	const medicine = medicineFor("prepOnDemand");
	if (medicine === null) return null;
	const its = healthItems("dose").filter(
		(dose) => dose.medicine === medicine.id,
	);
	const started = Math.max(
		...its
			.filter(({ pills, state }) => pills === 2 && state === "taken")
			.map(({ at }) => at),
		-Infinity,
	);
	if (started === -Infinity) return null;
	const sex = barebackTimes(now).filter((at) => at >= started);
	const rest = onDemandRest({ started, sex });
	const done = new Set(
		its.filter(({ state }) => state !== "moved").map(({ id }) => id),
	);
	const isOver = rest.every(
		({ from }) =>
			done.has(doseId(medicine.id, from)) || from + 12 * HOUR < now,
	);
	return isOver ? null : { medicine, started, sex, done };
}

/** What he should take today, the daily ones and those after a meet. */
export function toTake(now: number): DueDose[] {
	const course = openCourse(now);
	const rest =
		course === null
			? []
			: onDemandRest(course)
					.filter(
						({ from }) =>
							from > now - 12 * HOUR && from < now + 16 * HOUR,
					)
					.map(({ from }): DueDose => {
						const id = doseId(course.medicine.id, from);
						return {
							...{ id, medicine: course.medicine, pills: 1 },
							...{ due: from, at: from, state: "open" },
							takenAt: null,
						};
					})
					.filter(({ id }) => !course.done.has(id));
	return [
		...openToday({
			...{ medicines: medicines(), doses: healthItems("dose") },
			now,
		}),
		...rest,
	].sort((a, b) => a.at - b.at);
}

/** Meets that are still to come. */
export const plannedMeets = (now: number) =>
	healthItems("planned")
		.filter(({ at }) => at > now)
		.sort((a, b) => a.at - b.at);

export const testDays = (): WithId<TestDay>[] =>
	healthItems("testDay").sort((a, b) => b.day - a.day);

export function nextTestDay(): number | null {
	const [last] = testDays();
	return last === undefined
		? null
		: nextTest({
				last: last.day,
				months: ownHealthSettings().testMonths,
			});
}

/** Until when he should wait with sex, while that is still ahead. */
export const waitUntil = (now: number): number | null => {
	const latest = Math.max(
		...testDays().map(({ waitUntil }) => waitUntil ?? 0),
		0,
	);
	return latest > now ? latest : null;
};

/** When a daily one will be down to as many days as he wants to know of. */
export function lowOn(medicine: WithId<Medicine>, now: number): number | null {
	const left = leftOf(medicine);
	if (left === null || !isDaily(medicine) || medicine.paused) return null;
	const days =
		Math.floor(left / (medicine.pills * medicine.times.length)) -
		medicine.warnDays;
	return days <= 0 ? null : addDays(now, days);
}

/**
 * Tablets with ritonavir or cobicistat make an erection helper much stronger.
 */
export const boosterClash = (): boolean =>
	medicines().some(({ boosted, paused }) => boosted && !paused) &&
	medicines().some(({ use, paused }) => use === "erection" && !paused);

/** PEP only helps within 72 hours, and only while he should have had PrEP. */
export function pepHint(now: number): boolean {
	if (!ownHealthSettings().pepHint) return false;
	const sex = barebackTimes(now).filter((at) => at > now - 3 * DAY);
	if (sex.length === 0) return false;
	const prep = medicineFor("prepDaily");
	if (prep === null) return false;
	const taken = healthItems("dose").filter(
		(dose) =>
			dose.medicine === prep.id &&
			dose.state === "taken" &&
			dose.at > now - 7 * DAY,
	).length;
	// Four a week is what still protects men who have sex with men.
	return prep.since < now - 7 * DAY && taken < 4;
}

export const assistant = (): Assistant => assistantOf(all());
export const changeAssistant = async (
	change: Partial<Assistant>,
): Promise<void> => {
	await saveHealth({ ...assistant(), ...change }, ASSISTANT_ID);
};
export const assistantThere = (): boolean => healthOn() && extra("bottoming");
export const assistantOn = (): boolean => assistantThere() && assistant().on;

export const preps = (now: number): WithId<Prep>[] =>
	assistantOn()
		? healthItems("prep")
				.filter((prep) => isAhead(prep, now))
				.sort((a, b) => a.at - b.at)
		: [];
export const prepById = (id: string): WithId<Prep> | null =>
	healthItems("prep").find((one) => one.id === id) ?? null;

export async function changePrep(
	prep: WithId<Prep>,
	change: Partial<Prep>,
): Promise<void> {
	const { id, ...item } = prep;
	await saveHealth({ ...item, ...change }, id);
}

/** The erection helper he wants for this one. */
export function helperFor(prep: Prep): WithId<Medicine> | null {
	if (prep.plan === null)
		return assistant().useHelper ? medicineFor("erection") : null;
	const planned = healthItems("planned").find(({ id }) => id === prep.plan);
	return planned?.helper ? medicineById(planned.helper) : null;
}
export const stoolFor = (): WithId<Medicine> | null =>
	assistant().useStool ? medicineFor("stool") : null;

export const prepLines = (prep: Prep, now: number): Line[] =>
	linesOf({
		...{ assistant: assistant(), prep, now },
		helperHours: ownHealthSettings().helperHours,
		hasHelper: helperFor(prep) !== null,
		hasStool: stoolFor() !== null,
	});

/** Done, and for a medicine one pill less. */
export async function finishStep(
	prep: WithId<Prep>,
	{ line, taken = true }: { line: Line; taken?: boolean },
): Promise<void> {
	const now = Date.now();
	const { id, ...item } = prep;
	const changes: Change[] = [
		{ id, item: { ...item, done: { ...prep.done, [line.id]: now } } },
	];
	const medicine =
		line.kind === "helper"
			? helperFor(prep)
			: line.kind === "stool"
				? stoolFor()
				: null;
	if (medicine !== null && taken)
		changes.push({
			id:
				line.kind === "helper" && prep.plan !== null
					? `${HELPER}${prep.plan}`
					: `${id}:${line.id}`,
			item: {
				...{ kind: "dose", medicine: medicine.id, due: null },
				...{ state: "taken", at: now, pills: medicine.pills },
			},
		});
	await changeHealth(changes);
	if (line.kind === "helper" && !taken && prep.plan !== null)
		await changeHealth(
			changesFor({
				...{ group: `${HELPER}${prep.plan}`, answer: "skip", at: now },
			}),
		);
}

/** Without a plan, for a meet that just comes up. */
export const startPrep = (at: number): Promise<string> =>
	saveHealth(newPrep({ at }), `${PREP_OF}${crypto.randomUUID()}`);

export const newPrep = (part: Partial<Prep> & { at: number }): Prep => ({
	...{ kind: "prep", plan: null, later: 0, off: [], done: {}, rinses: [] },
	...{ skipWait: false, extra: false, stopped: false },
	...part,
});

type Answer = "taken" | "skip";

/** What one tap means, on a notification or in the app. */
export function changesFor({
	group,
	answer,
	at,
}: {
	group: string;
	answer: Answer;
	at: number;
}): Change[] {
	const dose = (
		medicine: string,
		change: Partial<ItemOf<"dose">>,
	): HealthItem => ({
		...{ kind: "dose", medicine, due: null, state: "taken", at, pills: 1 },
		...change,
	});
	if (group.startsWith(DOXY)) {
		const doxy = medicineFor("doxy");
		if (doxy === null) return [];
		const state = answer === "taken" ? "taken" : "notNeeded";
		return [
			{ id: group, item: dose(doxy.id, { state, pills: doxy.pills }) },
		];
	}
	for (const [start, part] of [
		[BEFORE_MEET, "prep"],
		[HELPER, "helper"],
	] as const) {
		if (!group.startsWith(start)) continue;
		const id = group.slice(start.length);
		const planned = healthItems("planned").find((one) => one.id === id);
		const medicine = planned?.[part] ? medicineById(planned[part]) : null;
		if (!planned || medicine === null) return [];
		if (answer === "skip") {
			const { id: _, ...item } = planned;
			return [{ id, item: { ...item, [part]: null } }];
		}
		const pills = part === "prep" ? 2 : medicine.pills;
		return [{ id: group, item: dose(medicine.id, { pills }) }];
	}
	const [medicine = "", due = ""] = group.split("@");
	const known = medicineById(medicine);
	if (known === null || !Number.isFinite(Number(due)) || due === "")
		return [];
	const isCourse = known.use === "prepOnDemand";
	return [
		{
			id: group,
			item: dose(known.id, {
				due: Number(due),
				state: answer === "taken" ? "taken" : "skipped",
				pills: isCourse ? 1 : known.pills,
			}),
		},
	];
}

export async function answerDose(
	group: string,
	answer: Answer,
	at: number = Date.now(),
): Promise<void> {
	await changeHealth(changesFor({ group, answer, at }));
	if (!__DEMO__)
		await invoke("health_notices_drop", { group }).catch((error: unknown) =>
			console.error(error),
		);
}

/** To another time, on this day only. */
export async function moveDose(dose: DueDose, to: number): Promise<void> {
	await saveHealth(
		{
			...{ kind: "dose", medicine: dose.medicine.id, due: dose.due },
			...{ state: "moved", at: to, pills: dose.pills },
		},
		dose.id,
	);
	if (!__DEMO__)
		await invoke("health_notices_drop", { group: dose.id }).catch(
			(error: unknown) => console.error(error),
		);
}

/** One that was not on any plan. */
export const takeNow = (medicine: WithId<Medicine>): Promise<string> =>
	saveHealth({
		...{ kind: "dose", medicine: medicine.id, due: null },
		...{ state: "taken", at: Date.now() },
		pills: medicine.use === "prepOnDemand" ? 2 : medicine.pills,
	});
