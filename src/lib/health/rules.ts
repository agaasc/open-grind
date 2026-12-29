/**
 * What the guidelines say about time, and nothing about doses. CDC for doxyPEP
 * and for how far back partners are told, EACS and NYC Health for PrEP on
 * demand, the Irish health service for the last day of a test.
 */
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export const DOXY_WINDOW = 72 * HOUR;
export const DOXY_PAUSE = 24 * HOUR;

export type DoxyClock = {
	/** The first bareback sex that no dose covers yet. */
	since: number;
	until: number;
	/** Before this another dose would be the second one within a day. */
	notBefore: number | null;
};

/**
 * One dose is for all the sex before it, so a night with several men is one
 * dose. Null when nothing is open: covered, not needed, or too late.
 */
export function doxyClock({
	sex,
	doses,
	dismissed = null,
	now,
}: {
	sex: readonly number[];
	doses: readonly number[];
	/** "Not needed" was tapped then. */
	dismissed?: number | null;
	now: number;
}): DoxyClock | null {
	const lastDose = Math.max(...doses, -Infinity);
	const covered = Math.max(lastDose, dismissed ?? -Infinity);
	const open = sex.filter(
		(at) =>
			// The clock of the page can be half a minute behind.
			at > covered && at <= now + 60_000 && now < at + DOXY_WINDOW,
	);
	if (open.length === 0) return null;
	const since = Math.min(...open);
	const again = lastDose + DOXY_PAUSE;
	return {
		since,
		until: since + DOXY_WINDOW,
		notBefore: again > now ? again : null,
	};
}

export type DoxyTimes = {
	/** After the sex. */
	first: number;
	/** Minutes after midnight, on the morning after. */
	morning: number;
	/** Before the window ends. */
	last: number;
};

export const DOXY_TIMES: DoxyTimes = {
	first: 2 * HOUR,
	morning: 9 * 60,
	last: 6 * HOUR,
};

const morningAfter = (at: number, minutes: number): number => {
	const day = new Date(at);
	// Sex at two in the night belongs to the evening before.
	if (day.getHours() >= 6) day.setDate(day.getDate() + 1);
	day.setHours(0, minutes, 0, 0);
	return day.getTime();
};

/** Never before the last dose is a day old, and never after the window. */
export function doxyReminders(
	{ since, until, notBefore }: DoxyClock,
	{ first, morning, last }: DoxyTimes = DOXY_TIMES,
): number[] {
	const times = [since + first, morningAfter(since, morning), until - last]
		.map((at) => Math.max(at, notBefore ?? at))
		.filter((at) => at > since && at < until);
	return [...new Set(times)].sort((one, other) => one - other);
}

export type OnDemandDose = {
	pills: 1 | 2;
	from: number;
	/** The same as `from` when it is a time and not a span. */
	to: number;
};

/** Before the first two pills are taken: when they are due for this sex. */
export const onDemandStart = (sex: number): OnDemandDose => ({
	pills: 2,
	from: sex - 24 * HOUR,
	to: sex - 2 * HOUR,
});

/**
 * After the first two pills: one a day, until two of them came after the last
 * sex, which is what "until 48 hours after the last time" comes to.
 */
export function onDemandRest({
	started,
	sex,
}: {
	started: number;
	sex: readonly number[];
}): OnDemandDose[] {
	const lastSex = Math.max(...sex, started);
	const doses: OnDemandDose[] = [];
	for (let day = 1; ; day++) {
		const at = started + day * DAY;
		doses.push({ pills: 1, from: at, to: at });
		if (day >= 2 && at >= lastSex + DAY) return doses;
	}
}

export type Infection =
	| "hiv"
	| "syphilis"
	| "gonorrhea"
	| "chlamydia"
	| "hepatitisB"
	| "hepatitisC";

export type SyphilisStage = "primary" | "secondary" | "latent";

const addMonths = (at: number, months: number): number => {
	const day = new Date(at);
	const date = day.getDate();
	day.setDate(1);
	day.setMonth(day.getMonth() + months);
	const longest = new Date(day.getFullYear(), day.getMonth() + 1, 0);
	day.setDate(Math.min(date, longest.getDate()));
	return day.getTime();
};

const STAGE_MONTHS: Record<SyphilisStage, number> = {
	primary: 3,
	secondary: 6,
	latent: 12,
};

/**
 * Since when sex counts for telling others. Null where the guideline leaves it
 * to the doctor.
 */
export function tellSince({
	infection,
	at,
	stage,
	symptomDays = 0,
}: {
	infection: Infection;
	/** The day of the test, or of the first symptom when that is known. */
	at: number;
	stage?: SyphilisStage;
	symptomDays?: number;
}): number | null {
	switch (infection) {
		case "gonorrhea":
		case "chlamydia":
			return at - 60 * DAY;
		case "syphilis":
			if (!stage) return null;
			return (
				addMonths(at, -STAGE_MONTHS[stage]) -
				(stage === "latent" ? 0 : symptomDays * DAY)
			);
		case "hiv":
		case "hepatitisB":
		case "hepatitisC":
			return null;
	}
}

const FINAL_TEST_DAYS: Partial<Record<Infection, number>> = {
	gonorrhea: 14,
	chlamydia: 14,
	hiv: 45,
	syphilis: 84,
};

/** When a negative test after this sex can be trusted. */
export function finalTest({
	infection,
	sex,
}: {
	infection: Infection;
	sex: number;
}): number | null {
	const days = FINAL_TEST_DAYS[infection];
	return days === undefined ? null : sex + days * DAY;
}

export const nextTest = ({
	last,
	months,
}: {
	last: number;
	months: number;
}): number => addMonths(last, months);
