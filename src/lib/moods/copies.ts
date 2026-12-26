import { invoke } from "@tauri-apps/api/core";
import z from "zod";

import { uploadProfilePhoto } from "#lib/api/users/profiles.ts";
import { discardStagedMedia } from "#lib/platform/media-file.ts";
import type { PickedMedia } from "#lib/platform/media-picker.ts";
import { toBase64 } from "#lib/util/base64.ts";
import { profilePhotoAddress } from "#lib/util/media.ts";

/** Whole groups of four, as each part is decoded on its own. */
const PART = 4 * 128 * 1024;
const DEMO_COPY = "R0lGODlhAQABAIAAAHd3dwAAACwAAAAAAQABAAACAkQBADs=";

/** The own photos themselves, by their hash. */
export async function copyPhotos(
	hashes: readonly string[],
): Promise<Record<string, string>> {
	const copies: Record<string, string> = {};
	for (const mediaHash of hashes) {
		copies[mediaHash] = __DEMO__
			? DEMO_COPY
			: toBase64(
					new Uint8Array(
						await invoke<ArrayBuffer>("read_proxied_photo", {
							url: profilePhotoAddress({
								mediaHash,
								size: "full",
							}),
						}),
					),
				);
	}
	return copies;
}

/** Puts a copy on the profile in use, as if it was picked from Photos. */
export async function uploadCopy(
	copy: string,
): Promise<{ mediaHash: string; pending: boolean }> {
	const media: PickedMedia = {
		source: "staged",
		key: crypto.randomUUID(),
		mimeType: "image/jpeg",
		id: z.string().parse(await invoke("stage_media")),
	};
	try {
		for (let at = 0; at < copy.length; at += PART)
			await invoke("append_staged_media", {
				id: media.id,
				chunk: copy.slice(at, at + PART),
			});
		return await uploadProfilePhoto(media);
	} finally {
		await discardStagedMedia([media]);
	}
}
