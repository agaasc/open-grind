import type { CachedMessage } from "#lib/chat-cache/model.ts";

export type ChatToCheck = {
	profileId: number | null;
	name: string;
	photo: string | null;
	/** Set for a chat of another account. */
	account?: number;
	messages: readonly CachedMessage[];
};

export type Candidate = {
	profileId: number;
	name: string;
	photo: string | null;
	otherAccount: boolean;
	/** Written in those days, by both together. */
	messages: number;
	/** On how many of the meetings both of them wrote. */
	meetings: number;
	/** The message closest to a meeting. */
	nearest: number;
};

/** A night belongs to the evening before it. */
const NIGHT_ENDS = 6;

/** The day of a meeting, with `around` whole days before and after it. */
export function daysAround({ at, around }: { at: number; around: number }): {
	from: number;
	to: number;
} {
	const day = new Date(at);
	const night = day.getHours() < NIGHT_ENDS ? 1 : 0;
	const [year, month, date] = [
		...[day.getFullYear(), day.getMonth(), day.getDate()],
	] as [number, number, number];
	return {
		from: new Date(year, month, date - night - around).getTime(),
		to: new Date(year, month, date + 1 + around).getTime(),
	};
}

/**
 * Whom he may have met: everyone who both got a message and sent one on the
 * day of a meeting. Those of most meetings first, then the closest in time.
 */
export function chattedAround({
	chats,
	meetings,
	around,
}: {
	chats: readonly ChatToCheck[];
	/** When they were. */
	meetings: readonly number[];
	around: number;
}): Candidate[] {
	const found = new Map<number, Candidate & { distance: number }>();
	const spans = meetings.map((at) => ({ at, ...daysAround({ at, around }) }));
	for (const { profileId, name, photo, account, messages } of chats) {
		if (profileId === null) continue;
		const written = messages.filter(({ reaction }) => !reaction);
		for (const { at, from, to } of spans) {
			const then = written.filter(
				(message) => message.at >= from && message.at < to,
			);
			if (!then.some(({ mine }) => mine)) continue;
			if (!then.some(({ mine }) => !mine)) continue;
			const nearest = then.reduce((best, message) =>
				Math.abs(message.at - at) < Math.abs(best.at - at)
					? message
					: best,
			).at;
			const distance = Math.abs(nearest - at);
			const before = found.get(profileId);
			if (before === undefined) {
				found.set(profileId, {
					...{ profileId, name, photo, nearest, distance },
					otherAccount: account !== undefined,
					messages: then.length,
					meetings: 1,
				});
				continue;
			}
			before.messages += then.length;
			before.meetings += 1;
			// The own account knows best what he looks like now.
			if (account === undefined && before.otherAccount)
				Object.assign(before, { name, photo, otherAccount: false });
			if (distance < before.distance)
				Object.assign(before, { nearest, distance });
		}
	}
	return [...found.values()]
		.sort((a, b) => b.meetings - a.meetings || a.distance - b.distance)
		.map(({ distance: _, ...candidate }) => candidate);
}
