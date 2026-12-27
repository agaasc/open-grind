import { invoke } from "@tauri-apps/api/core";
import z from "zod";

import { signedInProfileId } from "#lib/api/current-session.ts";
import { releaseAccount } from "#lib/api/sign-out.ts";
import { getProfile } from "#lib/api/users/profiles.ts";
import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
import { inboxLastViewed } from "#lib/chat/inbox-last-viewed.svelte.ts";
import { tapsLastViewed } from "#lib/interest/taps-last-viewed.ts";
import { noteFastMode } from "./fast-mode-after-switch";

/** The account in use included. */
export const MOST_ACCOUNTS = 3;

const otherAccountSchema = z.object({
	profileId: z.int().nonnegative(),
	lastUsed: z.number(),
	name: z.string().nullable(),
	photo: z.string().nullable(),
});
export type OtherAccount = z.infer<typeof otherAccountSchema>;

type Label = Pick<OtherAccount, "name" | "photo">;

export async function otherAccounts(): Promise<OtherAccount[]> {
	return z
		.array(otherAccountSchema)
		.parse(await invoke("other_accounts"))
		.toSorted((a, b) => b.lastUsed - a.lastUsed);
}

async function labelOf(profileId: number | null): Promise<Label> {
	const nobody = { name: null, photo: null };
	if (profileId === null) return nobody;
	try {
		const { displayName, medias } = await getProfile(profileId);
		return {
			name: displayName,
			photo: medias[0]?.mediaHash ?? null,
		};
	} catch (error) {
		console.error(error);
		return nobody;
	}
}

/** Everything the page holds belongs to one account, so it starts over. */
function startOver(): void {
	for (const marker of [inboxLastViewed, tapsLastViewed])
		marker.clearStored();
	location.replace("/");
}

export async function addAccount(current: number): Promise<void> {
	const label = await labelOf(current);
	await noteFastMode({ leaving: current, to: null });
	await releaseAccount();
	await invoke("set_account_aside", { label });
	startOver();
}

/** `current` is null on the sign-in page, where nobody is signed in. */
export async function switchAccount({
	to,
	current,
}: {
	to: number;
	current: number | null;
}): Promise<void> {
	if (preferencesSnapshot().confirmAccountSwitch)
		await invoke("account_switch_confirm");
	const label = await labelOf(current);
	await noteFastMode({ leaving: current, to });
	if (current !== null) await releaseAccount();
	try {
		await invoke("switch_account", { profileId: to, label });
	} catch (error) {
		// Stopped halfway: nobody or somebody else is signed in now.
		if ((await signedInProfileId().catch(() => null)) !== current)
			startOver();
		throw error;
	}
	startOver();
}

export const removeAccount = (profileId: number): Promise<void> =>
	invoke("forget_other_account", { profileId });

export const guardSwitching = (enabled: boolean): Promise<void> =>
	invoke("account_switch_guard", { enabled });

/** Closing Face ID is a decision and not a failure. */
export const wasCancelled = (error: unknown): boolean => error === "cancelled";
