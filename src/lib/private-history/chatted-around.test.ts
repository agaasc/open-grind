import { describe, expect, it } from "vitest";

import { type ChatToCheck, chattedAround, daysAround } from "./chatted-around";

const at = (day: number, hour: number, minute = 0) =>
	new Date(2026, 10, day, hour, minute).getTime();

const chat = (
	profileId: number | null,
	messages: [at: number, mine: boolean, reaction?: boolean][],
	account?: number,
): ChatToCheck => ({
	...{ profileId, name: `P${profileId}`, photo: null },
	...(account !== undefined && { account }),
	messages: messages.map(([when, mine, reaction = false], index) => ({
		...{ id: String(index), at: when, mine, text: "x", reaction },
	})),
});
const find = (chats: ChatToCheck[], meetings: number[], around = 0) =>
	chattedAround({ chats, meetings, around });

describe("who a meeting was with", () => {
	it("needs a message of both on that day, a reaction is none", () => {
		const found = find(
			[
				chat(1, [
					[at(12, 20), true],
					[at(12, 21), false],
				]),
				chat(2, [
					[at(12, 20), true],
					[at(13, 9), false],
				]),
				chat(3, [
					[at(12, 20), false],
					[at(12, 21), true, true],
				]),
				chat(null, [
					[at(12, 20), true],
					[at(12, 21), false],
				]),
			],
			[at(12, 22)],
		);
		expect(found.map(({ profileId }) => profileId)).toEqual([1]);
		expect(found[0]).toMatchObject({ messages: 2, nearest: at(12, 21) });
	});

	it("puts the closest first, and can look at the days around", () => {
		const chats = [
			chat(1, [
				[at(12, 9), true],
				[at(12, 10), false],
			]),
			chat(2, [
				[at(12, 21), true],
				[at(12, 21, 50), false],
			]),
			chat(3, [
				[at(13, 9), true],
				[at(13, 10), false],
			]),
		];
		const order = (around: number) =>
			find(chats, [at(12, 22)], around).map(({ profileId }) => profileId);
		expect(order(0)).toEqual([2, 1]);
		expect(order(1)).toEqual([2, 3, 1]);
	});

	it("counts the evening before for a meeting at night", () => {
		expect(daysAround({ at: at(13, 1), around: 0 })).toEqual({
			from: at(12, 0),
			to: at(14, 0),
		});
		expect(
			find(
				[
					chat(1, [
						[at(12, 23), true],
						[at(12, 23, 5), false],
					]),
				],
				[at(13, 1)],
			),
		).toHaveLength(1);
	});

	it("prefers whoever fits several meetings, over all accounts", () => {
		const found = find(
			[
				chat(1, [
					[at(12, 21), true],
					[at(12, 22), false],
				]),
				chat(
					2,
					[
						[at(12, 9), true],
						[at(12, 10), false],
					],
					42,
				),
				chat(2, [
					[at(20, 9), true],
					[at(20, 10), false],
				]),
			],
			[at(12, 22), at(20, 22)],
		);
		expect(found.map(({ profileId }) => profileId)).toEqual([2, 1]);
		expect(found[0]).toMatchObject({
			...{ meetings: 2, messages: 4, otherAccount: false },
		});
	});
});
