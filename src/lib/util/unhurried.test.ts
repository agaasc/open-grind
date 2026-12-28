import { afterEach, describe, expect, it, vi } from "vitest";

import { isTyping, readBitByBit, whenNotTyping } from "./unhurried";

const bytes = (text: string) =>
	new TextEncoder().encode(text).buffer as ArrayBuffer;
async function read(text: string) {
	const records: unknown[] = [];
	await readBitByBit(bytes(text), (record) => records.push(record));
	return records;
}

afterEach(() => vi.useRealTimers());

describe("reading a list bit by bit", () => {
	it("reads the same with a line for each and all on one", async () => {
		const list = [{ a: "],\\n[" }, { b: ["é", 1] }, 3];
		const each = `[${list.map((one) => JSON.stringify(one)).join(",\n")}]`;
		expect(await read(each)).toEqual(list);
		expect(await read(JSON.stringify(list))).toEqual(list);
		expect(await read("[]")).toEqual([]);
	});

	it("lets others have a turn in between", async () => {
		let turns = 0;
		const timer = setInterval(() => (turns += 1), 1);
		const slow = `[${Array.from({ length: 12 }, (_, k) => k).join(",\n")}]`;
		await readBitByBit(bytes(slow), () => {
			const until = performance.now() + 5;
			while (performance.now() < until);
		});
		clearInterval(timer);
		expect(turns).toBeGreaterThan(2);
	});
});

it("waits until nobody types, but not forever", async () => {
	vi.useFakeTimers();
	const type = () => document.dispatchEvent(new Event("input"));
	type();
	expect(isTyping()).toBe(true);
	const done = vi.fn();
	void whenNotTyping().then(done);
	await vi.advanceTimersByTimeAsync(1000);
	expect(done).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(1000);
	expect(done).toHaveBeenCalledOnce();

	const typing = setInterval(type, 500);
	type();
	const late = vi.fn();
	void whenNotTyping().then(late);
	await vi.advanceTimersByTimeAsync(55_000);
	expect(late).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(6_000);
	expect(late).toHaveBeenCalledOnce();
	clearInterval(typing);
});
