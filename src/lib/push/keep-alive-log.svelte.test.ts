import { beforeEach, describe, expect, it, vi } from "vitest";

const ios = vi.hoisted(() => ({ value: true }));
vi.mock("#lib/platform/os.ts", () => ({ isIosPlatform: () => ios.value }));

import { keepAliveLog } from "#lib/push/keep-alive-log.svelte.ts";

beforeEach(() => {
	ios.value = true;
	keepAliveLog.clear();
});

describe("the keep-alive log", () => {
	it("lists every notification with its time and the app state", () => {
		keepAliveLog.add("notified", "messages, app hidden");
		keepAliveLog.add("notified", "taps, app visible");
		const text = keepAliveLog.text();
		expect(text).toContain("Notifications shown (time, category, app state):");
		expect(text).toMatch(/ {2}\d{4}-\d\d-\d\d \d\d:\d\d:\d\d messages, app hidden/);
		expect(text).toMatch(/ {2}\d{4}-\d\d-\d\d \d\d:\d\d:\d\d taps, app visible/);
		expect(keepAliveLog.summary().join("\n")).toContain(
			"notifications shown: 2",
		);
	});

	it("keeps only times, kinds and short details", () => {
		keepAliveLog.add("ws", "chat.v1.message_sent");
		for (const entry of keepAliveLog.entries)
			expect(Object.keys(entry).sort()).toEqual(
				entry.detail === undefined ? ["kind", "t"] : ["detail", "kind", "t"],
			);
	});

	it("records nothing outside iOS", () => {
		ios.value = false;
		keepAliveLog.add("beat");
		expect(keepAliveLog.entries).toHaveLength(0);
	});

	it("keeps the newest entries when the log gets long", () => {
		for (let i = 0; i < 3700; i++) keepAliveLog.add("beat", String(i));
		expect(keepAliveLog.entries.length).toBeLessThanOrEqual(3600);
		expect(keepAliveLog.entries.at(-1)?.detail).toBe("3699");
	});
});
