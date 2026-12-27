import { expect, it } from "vitest";

import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";
import { mergeMessages, savableMedia } from "./model";

const message = (type: string, body: object, unsent = false) =>
	({ type, body, unsent }) as ApiResponseMessage;

it("saves what was sent without a limit", () => {
	const photo = { url: "p", width: 1, height: 2 };
	expect(savableMedia(message("Image", photo))?.url).toBe("p");
	expect(savableMedia(message("Audio", { url: "a" }))?.media.type).toBe(
		"audio",
	);
	for (const maxViews of [null, 2_147_483_647])
		expect(
			savableMedia(message("Video", { url: "v", maxViews }))?.url,
		).toBe("v");
});

it("never saves what was sent to be seen a few times, or taken back", () => {
	for (const one of [
		message("ExpiringImage", { url: "p", viewsRemaining: 1 }),
		message("Video", { url: "v", maxViews: 1 }),
		message("PrivateVideo", {
			url: "v",
			maxViews: null,
			viewsRemaining: 1,
		}),
		message("Video", { url: null, maxViews: null }),
		message("Album", { albumId: 1 }),
		message("Image", { url: "p" }, true),
	])
		expect(savableMedia(one)).toBeNull();
});

it("keeps a saved photo when the message is read again without it", () => {
	const one = { id: "a", at: 1, mine: true, text: null };
	const media = { type: "photo" as const, width: 1, height: 1 };
	const cached = [{ ...one, media }];
	expect(mergeMessages({ cached, incoming: [one] })[0]?.media).toEqual(media);
	expect(
		mergeMessages({ cached, incoming: [{ ...one, unsent: true }] })[0]
			?.media,
	).toBeUndefined();
});
