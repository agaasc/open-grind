import { goto } from "$app/navigation";
import { toast } from "svelte-sonner";

import { healthTab } from "#lib/health/health.svelte.ts";
import { readHealthAnswers } from "#lib/health/reminders.svelte.ts";
import { t } from "#lib/i18n/index.ts";
import { meetsTab } from "#lib/meets/meets.svelte.ts";
import { neighbours } from "#lib/mymeets/neighbours.ts";
import { currentPlatform } from "#lib/platform/os.ts";
import { describePrivateError } from "#lib/private-history/describe.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { takePushDeeplink, watchPush } from "#lib/push/index.ts";
import { PLANS_DEEPLINK } from "#lib/push/own-deeplinks.ts";
import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
import { appLock } from "./lock.svelte";

/** The code that Open Grind handed over, until the start screen took it. */
export const handedCode = $state<{ value: string | null }>({ value: null });

/** Whom to link once Open Grind looked someone up for him. */
class LinkingTo {
	personId = $state<string | null>(null);
}
export const linkingTo = new LinkingTo();

let waiting = $state<string | null>(null);

async function link(profileId: number): Promise<void> {
	const { personId } = linkingTo;
	linkingTo.personId = null;
	if (personId === null || privateHistory.personById(personId) === null)
		return;
	const saved = savedProfiles.of(profileId);
	await privateHistory.link({
		personId,
		profile: {
			...{ profileId, name: saved?.name ?? null },
			photo: saved?.photos[0] ?? null,
		},
	});
	toast.success(t("added.private.person.linked"));
	await goto(`/settings/history/${personId}`);
}

async function follow(url: string): Promise<void> {
	const [path, query = ""] = url.split("?", 2);
	const values = new URLSearchParams(query);
	switch (path) {
		case PLANS_DEEPLINK:
			meetsTab.part = "next";
			await goto("/chat");
			return;
		case "mymeets://linked":
			await link(Number(values.get("id")));
			return;
		case "opengrind://health":
			if (values.has("answer")) await readHealthAnswers();
			healthTab.part = "today";
			await goto("/health");
			return;
		default:
	}
}

/** A tap on a reminder, or a link of Open Grind. */
export function followLinks(): () => void {
	if (__DEMO__ || currentPlatform() !== "ios") return () => undefined;
	const failed = (error: unknown) => {
		console.error(error);
		toast.error(describePrivateError(error));
	};
	const take = async () => {
		const url = await takePushDeeplink();
		if (url === null) return;
		if (url.startsWith("mymeets://code?")) {
			const sealed = new URL(url).searchParams.get("sealed") ?? "";
			handedCode.value = await neighbours.takeCode(sealed);
		} else waiting = url;
	};
	const look = () => void take().catch(failed);
	let here = true;
	watchPush(({ deeplinkPending }) => {
		if (deeplinkPending && here) look();
	}).catch((error: unknown) => console.error(error));
	look();
	const stop = $effect.root(() => {
		$effect(() => {
			if (!appLock.open || waiting === null) return;
			const url = waiting;
			waiting = null;
			void follow(url).catch(failed);
		});
	});
	return () => {
		stop();
		here = false;
	};
}
