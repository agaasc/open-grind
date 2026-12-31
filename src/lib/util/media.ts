import { convertFileSrc } from "@tauri-apps/api/core";

import { demoMediaUrl } from "#lib/demo/index.ts";
import { isMyMeets } from "#lib/mymeets/here.ts";
import { thumbId } from "#lib/saved-profiles/photo-id.ts";
import { toBase64Url } from "#lib/util/base64.ts";

const MEDIA_SCHEME = "ogmedia";

const CDN_VARIANTS = {
	thumb: "thumb/320x320",
	full: "profile/1024x1024",
} as const;

const FETCHER_TAG = { image: "i", video: "v" } as const;

type ProxyOptions = { as?: keyof typeof FETCHER_TAG };

export function proxyMediaUrl(url: string, options?: ProxyOptions): string;
export function proxyMediaUrl(
	url: string | null | undefined,
	options?: ProxyOptions,
): string | null;
export function proxyMediaUrl(
	url: string | null | undefined,
	{ as = "image" }: ProxyOptions = {},
): string | null {
	if (typeof url !== "string") return null;
	if (__DEMO__) return url;
	if (!url.startsWith("https://")) return url;
	const payload = toBase64Url(new TextEncoder().encode(url));
	return convertFileSrc(`${FETCHER_TAG[as]}${payload}`, MEDIA_SCHEME);
}

export function isProxiedMediaUrl(url: URL): boolean {
	return (
		url.protocol === `${MEDIA_SCHEME}:` ||
		url.hostname === `${MEDIA_SCHEME}.localhost`
	);
}

/** A copy that is on this device already. */
export function isOnDevice(url: string): boolean {
	const parsed = URL.parse(url);
	return parsed !== null && isProxiedMediaUrl(parsed);
}

export function profileMediaUrl({
	mediaHash,
	size,
}: {
	mediaHash: string;
	size: keyof typeof CDN_VARIANTS;
}): string {
	if (__DEMO__) return demoMediaUrl(mediaHash);
	// Nobody is asked there, but Open Grind may have saved it.
	if (isMyMeets)
		return convertFileSrc(
			`s${size === "thumb" ? thumbId(mediaHash) : mediaHash}`,
			MEDIA_SCHEME,
		);
	return proxyMediaUrl(profilePhotoAddress({ mediaHash, size }));
}

/** Where Grindr keeps it, for downloading it to this device. */
export function profilePhotoAddress({
	mediaHash,
	size,
}: {
	mediaHash: string;
	size: keyof typeof CDN_VARIANTS;
}): string {
	return `https://cdns.grindr.com/images/${CDN_VARIANTS[size]}/${mediaHash}`;
}

export function retryMediaSrc({
	src,
	attempt,
}: {
	src: string;
	attempt: number;
}): string {
	return `${src}${src.includes("?") ? "&" : "?"}retry=${attempt}`;
}

export function firstFrameSrc(src: string): string {
	return `${src}#t=0.001`;
}

export function releaseVideoOnDestroy(video: HTMLVideoElement): () => void {
	return () => {
		video.removeAttribute("src");
		video.load();
	};
}
