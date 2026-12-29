import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

type Measured = { target: Element; borderBoxSize: { blockSize: number }[] };

let measure: (entries: Measured[]) => void;
const unobserve = vi.fn();

beforeEach(() => {
	vi.resetModules();
	vi.stubGlobal(
		"ResizeObserver",
		class {
			constructor(callback: (entries: Measured[]) => void) {
				measure = callback;
			}
			observe = vi.fn();
			unobserve = unobserve;
		},
	);
});
afterEach(() => vi.unstubAllGlobals());

describe("the height of a row in the chats list", () => {
	test("is still known after the list closed, so that it opens on the same row", async () => {
		const { lastRowHeight, rememberRowHeight } =
			await import("./row-heights");
		const row = {} as HTMLElement;
		expect(lastRowHeight("1:2")).toBeNull();

		const stop = rememberRowHeight("1:2")(row);
		measure([{ target: row, borderBoxSize: [{ blockSize: 117.5 }] }]);
		if (stop) stop();

		expect(unobserve).toHaveBeenCalledWith(row);
		expect(lastRowHeight("1:2")).toBe(117.5);
	});

	test("is not taken from a row that is not on the screen", async () => {
		const { lastRowHeight, rememberRowHeight } =
			await import("./row-heights");
		const row = {} as HTMLElement;
		rememberRowHeight("1:2")(row);
		measure([{ target: row, borderBoxSize: [{ blockSize: 98 }] }]);
		measure([{ target: row, borderBoxSize: [{ blockSize: 0 }] }]);
		expect(lastRowHeight("1:2")).toBe(98);
	});
});
