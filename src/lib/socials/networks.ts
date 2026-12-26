import { cleanNumber, hasCode, isNumber } from "#lib/phones/number.ts";
import type { SocialNetworks } from "#lib/model/users/profiles.ts";
import type { Network, SocialAccount } from "./model";

type Place = {
	name: string;
	/** Hosts whose links hold a name, and what stands before it. */
	links: RegExp | null;
	handle: RegExp;
	open: (handle: string) => string;
};

const NAME = "([A-Za-z0-9._-]+)";
const link = (hosts: string, before = "") =>
	new RegExp(
		`(?:https?:\\/\\/)?(?:www\\.|m\\.)?(?:${hosts})\\/${before}@?${NAME}`,
		"i",
	);
const number = (handle: string) => handle.replace(/\D/g, "");

const PLACES: Record<Exclude<Network, "other">, Place> = {
	instagram: {
		name: "Instagram",
		links: link("instagram\\.com|instagr\\.am"),
		handle: /^[a-z0-9._]{1,30}$/i,
		open: (handle) => `https://www.instagram.com/${handle}`,
	},
	telegram: {
		name: "Telegram",
		links: link("t\\.me|telegram\\.me"),
		handle: /^[a-z]\w{3,31}$/i,
		open: (handle) => `https://t.me/${handle}`,
	},
	snapchat: {
		name: "Snapchat",
		links: link("snapchat\\.com", "(?:add\\/)?"),
		handle: /^[a-z][a-z0-9._-]{2,14}$/i,
		open: (handle) => `https://www.snapchat.com/add/${handle}`,
	},
	x: {
		name: "X",
		links: link("x\\.com|twitter\\.com"),
		handle: /^\w{1,15}$/,
		open: (handle) => `https://x.com/${handle}`,
	},
	tiktok: {
		name: "TikTok",
		links: link("tiktok\\.com"),
		handle: /^[a-z0-9._]{2,24}$/i,
		open: (handle) => `https://www.tiktok.com/@${handle}`,
	},
	facebook: {
		name: "Facebook",
		links: link("facebook\\.com|fb\\.com"),
		handle: /^[a-z0-9.]{5,50}$/i,
		open: (handle) => `https://www.facebook.com/${handle}`,
	},
	whatsapp: {
		name: "WhatsApp",
		links: null,
		handle: /^\+\d{5,15}$/,
		open: (handle) => `https://wa.me/${number(handle)}`,
	},
	viber: {
		name: "Viber",
		links: null,
		handle: /^\+\d{5,15}$/,
		open: (handle) => `viber://chat?number=%2B${number(handle)}`,
	},
};

/** Pages of those places that are no one's name. */
const NOBODY =
	/^(?:p|reel|reels|stories|explore|share|profile\.php|groups|watch|events|i|s|c|joinchat|home|search|hashtag|status|add|intent)$/i;

/** Those that go by a phone number. */
export const byNumber = (network: Network): boolean =>
	network === "whatsapp" || network === "viber";

/** Null for a place without a name of its own here. */
export const networkName = (network: Network): string | null =>
	network === "other" ? null : PLACES[network].name;

const isLink = (text: string): boolean => {
	try {
		return ["https:", "http:"].includes(new URL(text).protocol);
	} catch {
		return false;
	}
};

/** Where it opens, null for one that is only a name. */
export function accountLink({ network, handle }: SocialAccount): string | null {
	if (network === "other") return isLink(handle) ? handle : null;
	return PLACES[network].open(handle);
}

/** As it is kept, null when it can not be one. A number may miss its code. */
export function readHandle({
	network,
	typed,
}: {
	network: Network;
	typed: string;
}): string | null {
	const text = typed.trim();
	if (network === "other") return text === "" ? null : text;
	if (byNumber(network)) {
		const digits = cleanNumber(text);
		return isNumber(digits) ? digits : null;
	}
	const { links, handle } = PLACES[network];
	const found = links?.exec(text)?.[1];
	const name = (found ?? text.replace(/^@/, "")).replace(/[.]+$/, "");
	return handle.test(name) && !(found && NOBODY.test(name)) ? name : null;
}

export const isComplete = ({ network, handle }: SocialAccount): boolean =>
	!byNumber(network) || hasCode(handle);

const SAYS: [Network, string][] = [
	["instagram", "instagram|insta|ig"],
	["telegram", "telegram|tg"],
	["snapchat", "snapchat|snap|sc"],
	["x", "twitter"],
	["tiktok", "tik\\s?tok"],
	["facebook", "facebook|fb"],
];
/** “insta: name”, “my ig is name” or “telegram @name”, never “snap me”. */
const SAID = SAYS.map(
	([network, words]) =>
		[
			network,
			new RegExp(
				`(?<![\\p{L}\\d])(?:${words})(?:\\s*(?:[:=\\-–]|\\bis\\b)\\s*@?|\\s+@)${NAME}`,
				"giu",
			),
		] as const,
);
/** After “insta is …” these are talk. */
const TALK =
	/^(?:not|the|a|my|on|off|down|private|public|better|fine|ok|okay|also|same|easier|good|broken|blocked|deleted|here|there|this|that|it|in|empty|boring|still|very|too|so|just|only|yes|no)$/i;

/** The accounts someone gives in a message. */
export function accountsIn(text: string): SocialAccount[] {
	const found: SocialAccount[] = [];
	const add = (network: Network, typed: string) => {
		const handle = readHandle({ network, typed });
		if (handle !== null) found.push({ network, handle });
	};
	for (const [network, place] of Object.entries(PLACES)) {
		if (place.links === null) continue;
		for (const [whole] of text.matchAll(
			new RegExp(`(?<![\\w.])${place.links.source}`, "gi"),
		))
			add(network as Network, whole);
	}
	for (const [network, said] of SAID)
		for (const [, name = ""] of text.matchAll(said))
			if (!TALK.test(name) && !/^(?:https?|www\.)/i.test(name))
				add(network, name);
	return found;
}

/** Those he shows on his Grindr profile. */
export function officialAccounts({
	instagram,
	twitter,
	facebook,
}: SocialNetworks): SocialAccount[] {
	const shown = [
		["instagram", instagram],
		["x", twitter],
		["facebook", facebook],
	] as const;
	return shown.flatMap(([network, given]) => {
		const handle = readHandle({ network, typed: given?.userId ?? "" });
		return handle === null ? [] : [{ network, handle }];
	});
}
