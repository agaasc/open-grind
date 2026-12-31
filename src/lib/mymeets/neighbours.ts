import { invoke } from "@tauri-apps/api/core";

import { conversationIdFor } from "#lib/chat/conversation-id.ts";
import { currentPlatform } from "#lib/platform/os.ts";
import { call } from "#lib/private-history/store.ts";

export type Neighbour = "opengrind" | "mymeets" | "grindr";

const usable = () => !__DEMO__ && currentPlatform() === "ios";

/** The other apps on this device, as far as iOS tells. */
export const neighbours = {
	async isHere(neighbour: Neighbour): Promise<boolean> {
		if (__DEMO__) return neighbour !== "mymeets";
		if (!usable()) return false;
		return invoke<boolean>("neighbour_here", { neighbour }).catch(
			() => false,
		);
	},
	/** Answers whether it opened. */
	async open(url: string): Promise<boolean> {
		if (__DEMO__) {
			sessionStorage.setItem("opened", url);
			return true;
		}
		return call<boolean>("neighbour_open", { url });
	},
	askForCode: () => call<boolean>("neighbour_code_ask"),
	giveCode: (key: string) => call<boolean>("neighbour_code_give", { key }),
	takeCode: (sealed: string) =>
		call<string>("neighbour_code_take", { sealed }),
};

export const linkTo = {
	profile: (profileId: number) => `opengrind://profile?id=${profileId}`,
	chat: (profileId: number) => `opengrind://chat?id=${profileId}`,
	/** Shows him, with a button that links him to this person. */
	lookUp: ({ profileId, name }: { profileId: number; name: string }) =>
		`opengrind://link?id=${profileId}&name=${encodeURIComponent(name)}`,
	linked: (profileId: number) => `mymeets://linked?id=${profileId}`,
	grindrChat: ({
		profileId,
		account,
	}: {
		profileId: number;
		account: number;
	}) =>
		`grindr://conversation?id=${conversationIdFor({
			profileId,
			ourProfileId: account,
		})}`,
};
