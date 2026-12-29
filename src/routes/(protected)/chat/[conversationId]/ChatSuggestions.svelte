<script module lang="ts">
	import { SvelteSet } from "svelte/reactivity";

	/** Until the app is opened again. */
	const hidden = new SvelteSet<string>();
</script>

<script lang="ts">
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import {
		addSuggestions,
		chatState,
		lastSeenOf,
		readPerson,
		SAID_NO,
		saidNo,
		suggestionsFor,
	} from "#lib/chat-details/chat-details.svelte.ts";
	import SuggestionSheet from "#lib/components/chat-details/SuggestionSheet.svelte";
	import SuggestionWords from "#lib/components/chat-details/SuggestionWords.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { passOver } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { ConversationState } from "./conversation-state.svelte";

	let {
		profile,
		ourProfileId,
	}: {
		profile: NonNullable<ConversationState["profile"]>;
		ourProfileId: number;
	} = $props();

	const { profileId } = $derived(profile);
	const offered = $derived(preferencesSnapshot().chatDetailsOffered);
	const owner = $derived({
		profileId,
		name: profile.name || null,
		photo: profile.mediaHash ?? null,
	});

	$effect(() => {
		const who = { profileId, ourProfileId };
		if (!offered || chatState(who) === "") return;
		untrack(() => {
			readPerson(who).catch((error: unknown) => console.error(error));
		});
	});

	const theirs = $derived(offered ? lastSeenOf(profileId) : null);
	const suggestions = $derived(
		offered && !hidden.has(`add ${profileId}`)
			? suggestionsFor(profileId, theirs).filter(
					({ instead }) => instead === null,
				)
			: [],
	);
	/** What is added without a look at each. */
	const plain = $derived(suggestions.filter(({ health }) => !health));
	const no = $derived(
		offered &&
			privateHistory.open &&
			!hidden.has(`no ${profileId}`) &&
			!privateHistory.person(profileId)?.no &&
			saidNo(profileId) !== null,
	);

	let choosing = $state(false);
	let busy = $state(false);

	async function saving(work: () => Promise<void>, done: string | null) {
		if (busy) return;
		busy = true;
		try {
			await work();
			if (done !== null) toast.success(done);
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

{#snippet card(
	label: string,
	title: string,
	onclose: () => void,
	body: import("svelte").Snippet,
)}
	<section
		aria-label={label}
		data-slot="chat-suggestions"
		class="pointer-events-auto flex flex-col gap-3 rounded-3xl border border-border bg-popover py-3 ps-4 pe-2 shadow-lg"
	>
		<div class="flex items-center gap-2">
			<h2 class="min-w-0 flex-1 font-semibold">{title}</h2>
			<Button
				variant="ghost"
				size="icon"
				class="-my-2"
				aria-label={t("added.chatDetails.card.notNow")}
				onclick={onclose}
			>
				<XIcon />
			</Button>
		</div>
		<div class="flex flex-col gap-3 pe-2">{@render body()}</div>
	</section>
{/snippet}

{#if no}
	{#snippet body()}
		<div class="grid grid-cols-2 gap-2">
			<Button
				size="lg"
				disabled={busy}
				onclick={() =>
					void saving(
						() =>
							privateHistory.note({
								profile: owner,
								details: {
									no: { by: "him", reason: "politeNo" },
								},
							}),
						null,
					)}
			>
				{t("added.chatDetails.no.mark")}
			</Button>
			<Button
				size="lg"
				variant="secondary"
				disabled={busy}
				onclick={() =>
					void saving(() => passOver(owner, [SAID_NO]), null)}
			>
				{t("added.chatDetails.no.no")}
			</Button>
		</div>
	{/snippet}
	{@render card(
		t("added.chatDetails.no.label"),
		t("added.chatDetails.no.title"),
		() => hidden.add(`no ${profileId}`),
		body,
	)}
{:else if suggestions.length > 0}
	{#snippet body()}
		{#if plain.length > 0}
			<SuggestionWords suggestions={plain} />
		{/if}
		<div class="flex gap-2">
			{#if plain.length > 0}
				<Button
					size="lg"
					class="flex-1"
					disabled={busy}
					onclick={() =>
						void saving(
							() =>
								addSuggestions([
									{ owner, theirs, suggestions: plain },
								]),
							t("added.chatDetails.saved"),
						)}
				>
					{t("added.chatDetails.card.addAll")}
				</Button>
			{/if}
			<Button
				size="lg"
				variant="secondary"
				class="flex-1"
				onclick={() => (choosing = true)}
			>
				{t("added.chatDetails.card.choose")}
			</Button>
		</div>
	{/snippet}
	{@render card(
		t("added.chatDetails.card.label"),
		t("added.chatDetails.card.title"),
		() => hidden.add(`add ${profileId}`),
		body,
	)}
{/if}
<SuggestionSheet
	bind:open={choosing}
	addition={{ owner, theirs, suggestions }}
/>
