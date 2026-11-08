import { hashString } from "#lib/util/random.ts";

export const demoBaseAvatarUrl =
	"https://api.dicebear.com/10.x/lorelei/svg?beardProbability=7&rotate=0&hairVariant=variant01:1,variant02:1,variant03:1,variant04:1,variant05:1,variant06:1,variant07:1,variant08:1,variant09:1,variant10:0.5,variant11:1,variant12:1,variant17:0.5,variant18:0.5,variant20:1,variant22:1,variant25:1,variant27:1,variant28:1,variant29:0.5,variant31:0.5,variant32:0.5,variant33:0.5,variant34:1,variant35:0.5,variant36:1,variant37:0.5,variant39:1,variant43:1,variant44:1,variant47:1&eyesVariant=variant01,variant02,variant03,variant04,variant05,variant06,variant07,variant08,variant09,variant10,variant12,variant13,variant14,variant15,variant16,variant17,variant18,variant19,variant20,variant21,variant22,variant24";

const demoGradients = [
	["141e30", "35577d"],
	["0f2027", "203a43"],
	["232526", "414345"],
	["3a1c71", "1e0a3c"],
	["16222a", "3a6073"],
	["42275a", "1a1423"],
] as const;

const demoMediaSeeds = new Map<string, string>();

/**
 * A generated gradient picture as a data URI. The app's content security policy
 * only lets images come from itself, data: and its own media scheme, so the demo
 * draws its pictures locally instead of loading them from an image site.
 */
export function placeholderImage({
	seed,
	width = 600,
	height = 800,
}: {
	seed: string;
	width?: number;
	height?: number;
}): string {
	const n = Math.abs(Number.parseInt(seed, 10) || hashString(seed));
	const [from, to] = demoGradients[n % demoGradients.length] ?? demoGradients[0];
	const hue = (n * 47) % 360;
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
		`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
		`<stop offset="0" stop-color="#${from}"/><stop offset="1" stop-color="#${to}"/></linearGradient></defs>` +
		`<rect width="100%" height="100%" fill="url(#g)"/>` +
		`<circle cx="${width * 0.5}" cy="${height * 0.38}" r="${Math.min(width, height) * 0.16}" fill="hsl(${hue} 55% 62%)" opacity="0.9"/>` +
		`<ellipse cx="${width * 0.5}" cy="${height * 0.82}" rx="${width * 0.32}" ry="${height * 0.26}" fill="hsl(${hue} 55% 62%)" opacity="0.9"/>` +
		`</svg>`;
	return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function picsum({
	seed,
	width = 600,
	height = 800,
}: {
	seed: string;
	width?: number;
	height?: number;
}): string {
	return `https://picsum.photos/seed/${encodeURIComponent(seed)}/${width}/${height}`;
}

export function unsplash({
	photo,
	width,
	height,
	blur,
}: {
	photo: string;
	width: number;
	height: number;
	blur: number;
}): string {
	return `https://images.unsplash.com/photo-${photo}?w=${width}&h=${height}&fit=crop&blur=${blur}`;
}

export function hashFromSeed(seed: string): string {
	let state = hashString(seed);
	let out = "";
	while (out.length < 40) {
		state = Math.imul(state ^ (state >>> 15), 2246822519) >>> 0;
		state = (state ^ (state >>> 13)) >>> 0;
		out += state.toString(16).padStart(8, "0");
	}
	return out.slice(0, 40);
}

export function registerPhoto(seed: string): string {
	const hash = hashFromSeed(seed);
	demoMediaSeeds.set(hash, seed);
	return hash;
}

export function demoMediaUrl(mediaHash: string): string;
export function demoMediaUrl(
	mediaHash: string | null | undefined,
): string | null;
export function demoMediaUrl(
	mediaHash: string | null | undefined,
): string | null {
	if (!mediaHash) return null;
	const seed = demoMediaSeeds.get(mediaHash) ?? mediaHash;
	return placeholderImage({ seed, width: 600, height: 600 });
}
