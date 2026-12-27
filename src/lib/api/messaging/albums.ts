import z from "zod";

import { cachedFetch } from "#lib/api/cache.ts";
import {
	fetchRest,
	sceneFaultResponse,
	uploadFileRest,
} from "#lib/api/transport.ts";
import { demoUploadAlbumContent } from "#lib/demo/index.ts";
import {
	type AlbumContentOrderRequest,
	albumContentProcessingResponseSchema,
	albumContentSchema,
	albumContentUploadResponseSchema,
	albumDetailsSchema,
	type AlbumExpirationType,
	albumMinSchema,
	type AlbumNameRequest,
	type AlbumFeedFilters,
	albumFeedResponseSchema,
	albumNameResponseSchema,
	type AlbumShareRequest,
	albumSharesResponseSchema,
	type AlbumStorageLimits,
	albumStorageLimitsSchema,
	type AlbumUnshareRequest,
	myAlbumsResponseSchema,
	sharedAlbumsResponseSchema,
} from "#lib/model/messaging/albums.ts";
import {
	mediaFileDescriptor,
	type MediaFileInspection,
} from "#lib/platform/media-file.ts";
import type { PickedMedia } from "#lib/platform/media-picker.ts";

const albumResponseSchema = z.object({
	...albumMinSchema.shape,
	...albumDetailsSchema.shape,
	content: z.array(
		z.object({
			...albumContentSchema.shape,
			remainingViews: z.int().optional(),
		}),
	),
});

export async function getAlbumContent(albumId: number) {
	return await fetchRest(`/v2/albums/${albumId}`).then((res) =>
		res.jsonParsed(albumResponseSchema),
	);
}

export type AlbumContentResponse = Awaited<ReturnType<typeof getAlbumContent>>;

/** The albums this person shares with us. */
export async function getAlbumsSharedBy(profileId: number) {
	return await fetchRest(`/v2/albums/shares/${profileId}`).then(
		(res) => res.jsonParsed(sharedAlbumsResponseSchema).albums,
	);
}

/** Everything that others share with us. Grindr does the filtering. */
export async function getAlbumFeed(filters: AlbumFeedFilters) {
	const chosen = Object.fromEntries(
		Object.entries(filters).filter(([, on]) => on),
	);
	return await fetchRest("/v3/pressie-albums/feed", {
		method: "POST",
		body: chosen,
	}).then((res) => res.jsonParsed(albumFeedResponseSchema).sharedAlbums);
}

export async function getMyAlbums() {
	return await fetchRest("/v1/albums").then((res) =>
		res.jsonParsed(myAlbumsResponseSchema),
	);
}

export const getAlbumStorageLimits = cachedFetch(() =>
	fetchRest("/v1/albums/storage").then((res) =>
		res.jsonParsed(albumStorageLimitsSchema),
	),
);

export async function getAlbumContentProcessing({
	albumId,
	contentId,
}: {
	albumId: number;
	contentId: number;
}) {
	return await fetchRest(
		`/v1/albums/${albumId}/content/${contentId}/processing`,
	).then((res) => res.jsonParsed(albumContentProcessingResponseSchema));
}

export async function shareAlbum({
	albumId,
	profileIds,
	expirationType = "INDEFINITE",
}: {
	albumId: number;
	profileIds: number[];
	expirationType?: AlbumExpirationType;
}) {
	await fetchRest(`/v4/albums/${albumId}/shares`, {
		method: "POST",
		body: {
			profiles: profileIds.map((profileId) => ({
				profileId,
				expirationType,
			})),
		} satisfies AlbumShareRequest,
	}).then((res) => res.assertOk());
}

export async function getAlbumShares(albumId: number) {
	return await fetchRest(`/v1/albums/${albumId}/shares`).then((res) =>
		res.jsonParsed(albumSharesResponseSchema),
	);
}

export async function unshareAlbum({
	albumId,
	profileIds,
}: {
	albumId: number;
	profileIds: number[];
}) {
	await fetchRest(`/v1/albums/${albumId}/unshares`, {
		method: "PUT",
		body: {
			profiles: profileIds.map((profileId) => ({
				profileId,
				shareId: crypto.randomUUID(),
			})),
		} satisfies AlbumUnshareRequest,
	}).then((res) => res.assertOk());
}

/**
 * Takes away our own access to an album of someone else. Grindr's app asks for
 * it with nothing but the album. For an own album it is refused with 403.
 */
export async function leaveAlbum(albumId: number) {
	await fetchRest(`/v1/albums/${albumId}/shares/remove`, {
		method: "PUT",
	}).then((res) => res.assertOk());
}

export async function createAlbum({
	albumName = null,
}: { albumName?: string | null } = {}) {
	return await fetchRest("/v2/albums", {
		method: "POST",
		body: { albumName } satisfies AlbumNameRequest,
	}).then((res) => res.jsonParsed(albumNameResponseSchema));
}

export async function renameAlbum({
	albumId,
	albumName,
}: {
	albumId: number;
	albumName: string | null;
}) {
	return await fetchRest(`/v2/albums/${albumId}`, {
		method: "PUT",
		body: { albumName } satisfies AlbumNameRequest,
	}).then((res) => res.jsonParsed(albumNameResponseSchema));
}

export async function deleteAlbum({ albumId }: { albumId: number }) {
	await fetchRest(`/v1/albums/${albumId}`, { method: "DELETE" }).then((res) =>
		res.assertOk(),
	);
}

export async function deleteAlbumContent({
	albumId,
	contentId,
}: {
	albumId: number;
	contentId: number;
}) {
	await fetchRest(`/v1/albums/${albumId}/content/${contentId}`, {
		method: "DELETE",
	}).then((res) => res.assertOk());
}

export async function addDrawerMediaToAlbum({
	albumId,
	mediaIds,
}: {
	albumId: number;
	mediaIds: number[];
}) {
	await fetchRest(
		`/v1/albums/${albumId}/content/chat/list-by-id?isFresh=false`,
		{ method: "POST", body: { ids: mediaIds } },
	).then((res) => res.assertOk());
}

export async function reorderAlbumContent({
	albumId,
	contentIds,
}: {
	albumId: number;
	contentIds: number[];
}) {
	await fetchRest(`/v1/albums/${albumId}/content/order`, {
		method: "POST",
		body: { contentIds } satisfies AlbumContentOrderRequest,
	}).then((res) => res.assertOk());
}

function albumContentQuery(inspection: MediaFileInspection): string {
	if (inspection.kind !== "video") return "";
	const { width, height } = inspection;
	if (width === undefined || height === undefined) return "";
	return `width=${width}&height=${height}&`;
}

export async function uploadAlbumContent({
	albumId,
	media,
	inspection,
	limits,
	profileId,
	onHashed,
}: {
	albumId: number;
	media: PickedMedia;
	inspection: MediaFileInspection;
	limits: Pick<AlbumStorageLimits, "maxContentSize">;
	profileId: number;
	onHashed?: (sha256: string) => void;
}): Promise<{ contentId: number; sha256: string | null }> {
	const path = `/v1/albums/${albumId}/content?${albumContentQuery(inspection)}isFresh=false`;
	if (__DEMO__) {
		(await sceneFaultResponse({ method: "POST", path }))?.assertOk();
		const uploaded = demoUploadAlbumContent({
			albumId,
			kind: inspection.kind,
		});
		onHashed?.(uploaded.sha256);
		return uploaded;
	}
	const file = mediaFileDescriptor(media);
	const { response, sha256 } = await uploadFileRest(path, {
		file,
		part: { name: "content", filename: "" },
		maxBodySize: limits.maxContentSize,
		profileId,
		onHashed,
	});
	const { contentId } = response.jsonParsed(albumContentUploadResponseSchema);
	return { contentId, sha256 };
}
