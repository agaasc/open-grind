import { invoke } from "@tauri-apps/api/core";

import { givenTo } from "./details.svelte";
import type { Crop, OwnPicture } from "./model";

/** Stands for the hash that a photo on Grindr has. */
export const OWN_PICTURE = "own-picture";

/** Long side of the picture on his profile, and of the square everywhere else. */
const FULL_PX = 1080;
const FACE_PX = 320;
const QUALITY = 0.8;
export const MOST_ZOOM = 5;

const jpeg = (copy: string): string => `data:image/jpeg;base64,${copy}`;

/** The picture we chose for him, the square one for lists. */
export function ownFace(profileId: number | null | undefined): string | null {
	const { picture } = givenTo(profileId);
	return picture === undefined ? null : jpeg(picture.face);
}

/** The same in full, for his profile. */
export function ownPhoto(profileId: number | null | undefined): string | null {
	const { picture } = givenTo(profileId);
	return picture === undefined ? null : jpeg(picture.full);
}

export type Size = { width: number; height: number };

/** The square that shows, in pixels of the picture, always inside of it. */
export function cropSquare(
	{ width, height }: Size,
	{ x, y, zoom }: Crop,
): { left: number; top: number; side: number } {
	const side =
		Math.min(width, height) / Math.min(MOST_ZOOM, Math.max(1, zoom));
	const within = (center: number, length: number) =>
		Math.min(Math.max(center * length - side / 2, 0), length - side);
	return { left: within(x, width), top: within(y, height), side };
}

/** The same crop with its middle where it really is, for moving on from it. */
export function settled(size: Size, crop: Crop): Crop {
	const { left, top, side } = cropSquare(size, crop);
	return {
		x: (left + side / 2) / size.width,
		y: (top + side / 2) / size.height,
		zoom: Math.min(size.width, size.height) / side,
	};
}

/** What can be drawn. Its links can not, so the page gets the file itself. */
export async function openPicture(
	from: { vaultId: string } | { url: string } | { copy: string },
): Promise<ImageBitmap> {
	let bytes: BlobPart;
	if ("copy" in from)
		bytes = Uint8Array.from(atob(from.copy), (one) => one.charCodeAt(0));
	else if ("vaultId" in from)
		bytes = await invoke<ArrayBuffer>("photo_vault_photo", {
			id: from.vaultId,
		});
	else if (__DEMO__) bytes = await (await fetch(from.url)).arrayBuffer();
	else
		bytes = await invoke<ArrayBuffer>("read_proxied_photo", {
			url: from.url,
		});
	return await createImageBitmap(new Blob([bytes]));
}

function draw(
	picture: ImageBitmap,
	from: { left: number; top: number } & Size,
	to: Size,
): string {
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(to.width));
	canvas.height = Math.max(1, Math.round(to.height));
	const context = canvas.getContext("2d");
	if (context === null) throw new Error("No canvas to draw on");
	context.imageSmoothingQuality = "high";
	context.drawImage(
		picture,
		...([from.left, from.top, from.width, from.height] as const),
		...([0, 0, canvas.width, canvas.height] as const),
	);
	const url = canvas.toDataURL("image/jpeg", QUALITY);
	const copy = url.split(",", 2)[1];
	if (!url.startsWith("data:image/jpeg") || !copy)
		throw new Error("The picture could not be drawn");
	return copy;
}

/** The square in the middle of a photo, for a notification. */
export async function copyForNotice(url: string): Promise<string> {
	const picture = await openPicture({ url });
	const { left, top, side } = cropSquare(picture, {
		x: 0.5,
		y: 0.5,
		zoom: 1,
	});
	const face = Math.min(FACE_PX, side);
	return draw(
		picture,
		{ left, top, width: side, height: side },
		{ width: face, height: face },
	);
}

/** A small copy of its own, so the vault can stay locked. */
export function copyOf(picture: ImageBitmap): string {
	const { width, height } = picture;
	const scale = Math.min(1, FULL_PX / Math.max(width, height));
	return draw(
		picture,
		{ left: 0, top: 0, width, height },
		{ width: width * scale, height: height * scale },
	);
}

export function cropped(
	picture: ImageBitmap,
	{ full, crop }: { full: string; crop: Crop },
): OwnPicture {
	const { left, top, side } = cropSquare(picture, crop);
	const face = Math.min(FACE_PX, side);
	return {
		...{ full, crop },
		face: draw(
			picture,
			{ left, top, width: side, height: side },
			{ width: face, height: face },
		),
	};
}
