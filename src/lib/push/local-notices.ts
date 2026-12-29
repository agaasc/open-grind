import { invoke } from "@tauri-apps/api/core";

import { copyForNotice, ownFace } from "#lib/details/picture.ts";
import { extra } from "#lib/extras/extras.svelte.ts";
import { currentPlatform } from "#lib/platform/os.ts";
import { mayUseLocation } from "#lib/keep-alive/permission.ts";
import { profileMediaUrl } from "#lib/util/media.ts";
import { TAP_TAG_PREFIX, type Announcement } from "./types";

const TAPS_THREAD = "taps";
const PICTURE_WAIT_MS = 5_000;

/** Whether the app makes its notifications itself, which only iOS needs. */
export const localNoticesOn = (): boolean =>
	extra("localNotices") && currentPlatform() === "ios";

export type Sender = {
	profileId: number | undefined;
	/** Of his photo on Grindr. */
	mediaHash: string | null;
	/** Another one of ours that is on this device, before that of Grindr. */
	own?: string | null;
};

const base64Of = (url: string): string | null => url.split(",", 2)[1] ?? null;

/** Ours before the one on Grindr. The message does not wait long for it. */
export async function pictureOf({
	profileId,
	mediaHash,
	own: kept = null,
}: Sender): Promise<string | null> {
	const own = ownFace(profileId);
	if (own !== null) return base64Of(own);
	const url =
		kept ??
		(mediaHash === null
			? null
			: profileMediaUrl({ mediaHash, size: "thumb" }));
	if (url === null) return null;
	const late = new Promise<null>((resolve) =>
		setTimeout(() => resolve(null), PICTURE_WAIT_MS),
	);
	return await Promise.race([copyForNotice(url), late]).catch(
		(error: unknown) => {
			console.error("[local-notices] no picture", error);
			return null;
		},
	);
}

export async function showLocalNotice(
	{ category, tag, messageId, title, body }: Announcement,
	sender: Sender,
): Promise<void> {
	const chat = category === "messages";
	await invoke("local_notice_show", {
		notice: {
			thread: chat ? chatThread(tag) : TAPS_THREAD,
			id: chat
				? (messageId ?? tag)
				: `${tag.replace(TAP_TAG_PREFIX, "")}-${Date.now()}`,
			title,
			body,
			picture: await pictureOf(sender),
		},
	});
}

const chatThread = (conversationId: string): string => `chat:${conversationId}`;

export function withdrawLocalNotice({
	conversationId,
	messageId,
}: {
	conversationId: string;
	messageId?: string;
}): void {
	if (!localNoticesOn()) return;
	invoke("local_notice_withdraw", {
		thread: chatThread(conversationId),
		id: messageId ?? null,
	}).catch((error: unknown) => console.error(error));
}

export async function withdrawReadLocalNotices(
	conversationIds: readonly string[],
): Promise<void> {
	if (!localNoticesOn() || conversationIds.length === 0) return;
	const read = new Set(conversationIds.map(chatThread));
	const shown = await invoke<string[]>("local_notice_threads").catch(
		() => [],
	);
	for (const thread of new Set(shown))
		if (read.has(thread))
			withdrawLocalNotice({ conversationId: thread.slice(5) });
}

export function withdrawTapNotices(): void {
	if (!localNoticesOn()) return;
	invoke("local_notice_withdraw", { thread: TAPS_THREAD, id: null }).catch(
		(error: unknown) => console.error(error),
	);
}

/** Null when both are allowed, or else what is missing. */
export async function missingForLocalNotices(): Promise<
	"notices" | "location" | null
> {
	if (__DEMO__) return null;
	if (!(await invoke<boolean>("local_notice_permission"))) return "notices";
	return (await mayUseLocation()) ? null : "location";
}
