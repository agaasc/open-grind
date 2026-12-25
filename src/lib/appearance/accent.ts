export type Hsl = { hue: number; saturation: number; lightness: number };

/** The yellow of the app, close enough to start from. */
export const ORIGINAL_ACCENT: Hsl = { hue: 48, saturation: 100, lightness: 50 };

export const accentPresets = [
	{ id: "orange", color: "#fa7b24" },
	{ id: "red", color: "#f0424f" },
	{ id: "pink", color: "#f368ae" },
	{ id: "purple", color: "#ac7cf4" },
	{ id: "blue", color: "#4798f5" },
	{ id: "teal", color: "#33ccc2" },
	{ id: "green", color: "#4dcc77" },
	{ id: "sand", color: "#cdb798" },
	{ id: "grey", color: "#b3b7be" },
] as const;

const CHANNELS = [1, 3, 5] as const;

const channelsOf = (color: string): number[] =>
	CHANNELS.map((at) => Number.parseInt(color.slice(at, at + 2), 16) / 255);

export function toHex({ hue, saturation, lightness }: Hsl): string {
	const s = saturation / 100;
	const l = lightness / 100;
	const reach = s * Math.min(l, 1 - l);
	const channel = (offset: number) => {
		const at = (offset + hue / 30) % 12;
		const value = l - reach * Math.max(-1, Math.min(at - 3, 9 - at, 1));
		return Math.round(255 * value)
			.toString(16)
			.padStart(2, "0");
	};
	return `#${channel(0)}${channel(8)}${channel(4)}`;
}

export function toHsl(color: string): Hsl {
	const [r = 0, g = 0, b = 0] = channelsOf(color);
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const span = max - min;
	const l = (max + min) / 2;
	const turn = () => {
		if (span === 0) return 0;
		if (max === r) return ((g - b) / span + 6) % 6;
		if (max === g) return (b - r) / span + 2;
		return (r - g) / span + 4;
	};
	return {
		hue: Math.round(turn() * 60) % 360,
		saturation:
			span === 0
				? 0
				: Math.round((100 * span) / (1 - Math.abs(2 * l - 1))),
		lightness: Math.round(100 * l),
	};
}

/** How bright a colour looks, from 0 to 1, as WCAG counts it. */
export function luminance(color: string): number {
	const [r = 0, g = 0, b = 0] = channelsOf(color).map((value) =>
		value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
	);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The colour itself, or a lighter one when it would be too dark to see. */
function atLeast({ color, light }: { color: string; light: number }): string {
	const hsl = toHsl(color);
	let lighter = color;
	while (luminance(lighter) < light && hsl.lightness < 100) {
		hsl.lightness += 1;
		lighter = toHex(hsl);
	}
	return lighter;
}

/** Readable as text on the black background of the app. */
const VISIBLE = 0.15;
/** Bright enough for the black text of a message. */
const UNDER_BLACK_TEXT = 0.3;
/** From here on, black text reads better than white. */
const BLACK_READS_BETTER = 0.18;

export const visibleAccent = (color: string): string =>
	atLeast({ color, light: VISIBLE });

export const textOn = (color: string): string =>
	luminance(color) > BLACK_READS_BETTER ? "#111111" : "#ffffff";

const RECEIVED_HUE = 200;

/** Received messages are blue, so they give way to a blue of his own. */
function looksReceived(color: string): boolean {
	const { hue, saturation } = toHsl(color);
	return saturation > 25 && Math.abs(hue - RECEIVED_HUE) < 40;
}

/** Everything in the styles that is yellow, in the chosen colour. */
export function accentVariables(chosen: string): Record<string, string> {
	const color = visibleAccent(chosen);
	const text = textOn(color);
	return {
		"--primary": color,
		"--primary-foreground": text,
		"--accent": color,
		"--accent-foreground": text,
		"--sidebar-primary": color,
		"--sidebar-primary-foreground": text,
		"--favorite": color,
		"--message-bubble-out": atLeast({ color, light: UNDER_BLACK_TEXT }),
		...(looksReceived(color) ? { "--message-bubble-in": "#d4d4d8" } : {}),
	};
}

let applied: string[] = [];

export function applyAccent(chosen: string | null): void {
	const { style } = document.documentElement;
	for (const name of applied) style.removeProperty(name);
	const variables = chosen === null ? {} : accentVariables(chosen);
	for (const [name, value] of Object.entries(variables))
		style.setProperty(name, value);
	applied = Object.keys(variables);
}
