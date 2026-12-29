import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke, on, face, copy } = vi.hoisted(() => ({
	invoke: vi.fn(),
	on: { value: true },
	face: { value: null as string | null },
	copy: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
	...(await importOriginal<typeof import("@tauri-apps/api/core")>()),
	invoke,
}));
vi.mock("#lib/extras/extras.svelte.ts", () => ({
	extra: () => on.value,
	isOriginal: () => false,
	anyExtra: () => on.value,
}));
vi.mock("#lib/platform/os.ts", async (importOriginal) => ({
	...(await importOriginal<typeof import("#lib/platform/os.ts")>()),
	currentPlatform: () => "ios",
}));
vi.mock("#lib/details/picture.ts", () => ({
	ownFace: () => face.value,
	copyForNotice: copy,
}));

import {
	showLocalNotice,
	withdrawLocalNotice,
	withdrawReadLocalNotices,
} from "./local-notices";

const message = {
	...({ category: "messages", tag: "7:9", messageId: "m1" } as const),
	...{ title: "Theo", body: "Hi", deeplink: "" },
};
const sender = { profileId: 7, mediaHash: "a".repeat(40) };

beforeEach(() => {
	invoke.mockReset().mockResolvedValue(null);
	copy.mockReset().mockResolvedValue("fromGrindr");
	on.value = true;
	face.value = null;
});

describe("the notifications of the app itself", () => {
	it("show the picture given to him before the one on Grindr", async () => {
		face.value = "data:image/jpeg;base64,ours";
		await showLocalNotice(message, sender);
		const notice = {
			...{ thread: "chat:7:9", id: "m1", title: "Theo", body: "Hi" },
			picture: "ours",
		};
		expect(invoke).toHaveBeenCalledWith("local_notice_show", { notice });
		expect(copy).not.toHaveBeenCalled();
		face.value = null;
		await showLocalNotice(message, sender);
		expect(invoke).toHaveBeenLastCalledWith("local_notice_show", {
			notice: { ...notice, picture: "fromGrindr" },
		});
	});

	it("come without a picture when there is none", async () => {
		copy.mockRejectedValue(new Error("offline"));
		await showLocalNotice(message, sender);
		await showLocalNotice(message, { ...sender, mediaHash: null });
		for (const [, args] of invoke.mock.calls)
			expect(args).toMatchObject({ notice: { picture: null } });
	});

	it("go away with the chat that was read", async () => {
		invoke.mockResolvedValue(["chat:7:9", "chat:8:9", "taps"]);
		await withdrawReadLocalNotices(["7:9"]);
		expect(invoke).toHaveBeenLastCalledWith("local_notice_withdraw", {
			thread: "chat:7:9",
			id: null,
		});
		expect(invoke).toHaveBeenCalledTimes(2);
		on.value = false;
		withdrawLocalNotice({ conversationId: "7:9" });
		await withdrawReadLocalNotices(["7:9"]);
		expect(invoke).toHaveBeenCalledTimes(2);
	});
});
