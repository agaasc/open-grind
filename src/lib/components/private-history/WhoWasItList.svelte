<script lang="ts">
	import { signedInProfileIdSnapshot } from "#lib/api/current-session.ts";
	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import {
		formatClockTime,
		formatDate,
		formatInteger,
	} from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import {
		type Candidate,
		chattedAround,
	} from "#lib/private-history/chatted-around.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { knowsEveryChat } from "#lib/private-history/texted.svelte.ts";
	import type { ProfileOfPerson } from "#lib/private-history/private-history-state.svelte.ts";
	import PersonPhoto from "./PersonPhoto.svelte";

	let {
		meetings,
		present,
		disabled,
		onchoose,
		onnone,
	}: {
		/** When they were. */
		meetings: readonly number[];
		/** Ids of those already named at all of them. */
		present: readonly string[];
		disabled: boolean;
		onchoose: (profile: ProfileOfPerson) => void;
		onnone: () => void;
	} = $props();

	let around = $state(0);

	$effect(() => {
		oldChats.load().catch((error: unknown) => console.error(error));
	});

	const ourProfileId = $derived(signedInProfileIdSnapshot());
	const found = $derived(
		chattedAround({
			chats: [
				...(chatCache()?.chats ?? []),
				...(ourProfileId === null
					? []
					: oldChats.besides(ourProfileId)),
			],
			...{ meetings, around },
		}).filter(({ profileId }) => {
			const person = privateHistory.person(profileId);
			return person === null || !present.includes(person.id);
		}),
	);

	const day = (at: number) =>
		formatDate({ date: new Date(at), preset: "monthDayYear" });
	const about = ({
		profileId,
		messages,
		meetings: on,
		otherAccount,
	}: Candidate) =>
		[
			t("added.private.who.messages", { count: messages }),
			...(meetings.length > 1
				? [
						t("added.private.who.onMeetings", {
							some: formatInteger(on),
							total: formatInteger(meetings.length),
						}),
					]
				: []),
			...(otherAccount ? [t("added.private.who.otherAccount")] : []),
			...(privateHistory.person(profileId) === null
				? []
				: [t("added.private.who.inJournal")]),
		].join(", ");
</script>

<div class="flex min-h-0 flex-col gap-3" data-slot="who-was-it">
	<p class="text-sm text-muted-foreground" role="status">
		{found.length === 0
			? t(
					around === 0
						? "added.private.who.nobody"
						: "added.private.who.nobodyAround",
				)
			: t("added.private.who.found", { count: found.length })}
		{#if !knowsEveryChat()}
			{t("added.private.who.stillLoading")}
		{/if}
	</p>
	{#if found.length > 0}
		<ul class="flex flex-col">
			{#each found as candidate (candidate.profileId)}
				{@const { profileId, name, photo, nearest } = candidate}
				<li class="border-b last:border-b-0">
					<button
						type="button"
						{disabled}
						class="flex min-h-18 w-full items-center gap-3 py-2 text-start"
						onclick={() => onchoose({ profileId, name, photo })}
					>
						<PersonPhoto
							{name}
							{photo}
							{profileId}
							class="size-13"
						/>
						<span class="flex min-w-0 flex-1 flex-col">
							<span class="truncate font-medium" translate="no">
								{nameFor(profileId, name) ||
									t("added.private.with.unnamed")}
							</span>
							<span class="text-sm text-muted-foreground">
								{about(candidate)}
							</span>
						</span>
						<span
							class="flex shrink-0 flex-col items-end text-sm text-muted-foreground"
						>
							<span>{formatClockTime(nearest)}</span>
							{#if around > 0 || meetings.length > 1}
								<span class="text-xs">{day(nearest)}</span>
							{/if}
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	<Button
		variant="secondary"
		size="lg"
		class="shrink-0"
		aria-pressed={around > 0}
		onclick={() => (around = around > 0 ? 0 : 1)}
	>
		{t(
			around > 0
				? "added.private.who.onlyThatDay"
				: "added.private.who.around",
		)}
	</Button>
	<Button variant="ghost" size="lg" class="shrink-0" onclick={onnone}>
		{t("added.private.who.none")}
	</Button>
</div>
