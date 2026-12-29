<script lang="ts">
	import { untrack } from "svelte";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		addSuggestions,
		chatState,
		readPerson,
		suggestionsFor,
	} from "#lib/chat-details/chat-details.svelte.ts";
	import { CHANGES, type OnProfile } from "#lib/chat-details/suggest.ts";
	import { wordsFor } from "#lib/chat-details/words-for.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { noted, passOver } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import { currentPlatform } from "#lib/platform/os.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";

	let {
		profile,
		ourProfileId,
	}: {
		/** As Grindr has him. */
		profile: Profile;
		ourProfileId: number;
	} = $props();

	const { profileId } = $derived(profile);
	const theirs = $derived(profile as OnProfile);
	const owner = $derived({
		profileId,
		name: profile.displayName,
		photo: profile.medias[0]?.mediaHash ?? null,
	});
	let busy = $state(false);

	/** Without anything of ours there is nothing to change. */
	const saved = $derived.by(() => {
		const { given } = noted(profileId);
		return CHANGES.some((key) => given[key] !== undefined);
	});
	$effect(() => {
		if (saved && currentPlatform() === "ios")
			oldChats.load().catch((error: unknown) => console.error(error));
	});
	$effect(() => {
		if (!saved) return;
		const who = { profileId, ourProfileId };
		if (chatState(who) === "") return;
		untrack(() => {
			readPerson(who).catch((error: unknown) => console.error(error));
		});
	});

	const change = $derived(
		suggestionsFor(profileId, theirs).find(
			({ instead }) => instead !== null,
		),
	);

	async function saving(work: Promise<void>) {
		busy = true;
		try {
			await work;
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: t("added.chatDetails.saveFailed"),
				error,
			});
		} finally {
			busy = false;
		}
	}
</script>

{#if change !== undefined && change.instead !== null}
	<section
		aria-label={t("added.chatDetails.change.label")}
		data-slot="chat-change"
		class="mt-6 flex flex-col gap-3.5 rounded-3xl bg-muted/60 p-4"
	>
		<div class="flex flex-col gap-1">
			<span class="font-semibold">
				{t("added.chatDetails.change.title", {
					before: wordsFor({
						key: change.key,
						value: change.instead,
					}),
					after: wordsFor(change),
				})}
			</span>
			<span
				class="line-clamp-4 text-sm wrap-anywhere text-muted-foreground"
			>
				{t("added.chatDetails.change.note", { said: change.said })}
			</span>
		</div>
		<div class="grid grid-cols-2 gap-2">
			<Button
				size="lg"
				disabled={busy}
				onclick={() =>
					void saving(
						addSuggestions([
							{ owner, theirs, suggestions: [change] },
						]),
					)}
			>
				{t("added.chatDetails.change.change")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				disabled={busy}
				onclick={() => void saving(passOver(owner, [change.id]))}
			>
				{t("added.chatDetails.change.keep")}
			</Button>
		</div>
	</section>
{/if}
