<script lang="ts">
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { blocked, faces } from "#lib/meets/people.svelte.ts";
	import {
		type BlockedPerson,
		type NoFilter,
		noFilters,
		noRows,
	} from "#lib/meets/people.ts";
	import {
		goneNames,
		noNames,
		reasonNames,
	} from "#lib/private-history/describe.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import PersonLine from "./PersonLine.svelte";

	const PAGE = 50;

	let filter = $state<NoFilter>("all");
	let most = $state(PAGE);

	const faceOf = $derived(faces());
	const blocks = $derived(blocked());
	const isBlocked = $derived.by(() => {
		const ids = new Set(blocks.map(({ profileId }) => profileId));
		return (id: number | null) => id !== null && ids.has(id);
	});
	const rows = $derived(
		filter === "blocked"
			? []
			: noRows(privateHistory.people, isBlocked).filter(
					({ no }) => filter === "all" || no.by === filter,
				),
	);
	const shownBlocks = $derived(
		filter === "all" || filter === "blocked"
			? blocks
			: blocks.filter(({ by }) => (by === "us") === (filter === "me")),
	);
	const kept = $derived(shownBlocks.filter((one) => one.kept));
	const others = $derived(shownBlocks.filter((one) => !one.kept));

	/** Of someone blocked long ago often only the number is known. */
	const named = (one: BlockedPerson) => {
		const { name, photo } = faceOf(one);
		const id = t("added.private.person.linkId", {
			id: String(one.profileId),
		});
		return { name: name || id, photo };
	};
	const day = (at: number | null) =>
		at === null ? "" : formatDate({ date: at, preset: "monthDayYear" });
	const joined = (parts: readonly string[]) =>
		parts.filter((part) => part !== "").join(", ");
</script>

{#snippet blockedList(title: string, list: readonly BlockedPerson[])}
	{#if list.length > 0}
		<section class="flex flex-col gap-1" data-slot="meets-blocked">
			<h2 class="px-1 text-sm font-semibold">{title}</h2>
			{#each list.slice(0, most) as one (one.profileId)}
				<PersonLine
					person={one.person}
					face={named(one)}
					href={`/profile/${one.profileId}`}
					lines={[
						t(goneNames[one.by]),
						joined([day(one.at ?? one.person?.no?.at ?? null)]),
					]}
				/>
			{/each}
			{#if list.length > most}
				<button
					type="button"
					class="min-h-11 text-sm font-medium text-primary"
					onclick={() => (most += PAGE)}
				>
					{t("added.oldChats.more")}
				</button>
			{/if}
		</section>
	{/if}
{/snippet}

<ChoiceChips
	label={t("added.meets.filter.title")}
	options={noFilters.map((value) => ({
		value,
		name: t(`added.meets.no.filter.${value}`),
	}))}
	selected={[filter]}
	onToggle={(value) => {
		filter = value;
		most = PAGE;
	}}
/>
{@render blockedList(t("added.meets.no.blockedKept"), kept)}
{#if rows.length > 0}
	<section class="flex flex-col gap-1" data-slot="meets-no">
		<h2 class="px-1 text-sm font-semibold">
			{t("added.meets.no.notInterested")}
		</h2>
		{#each rows as { person, no } (person.id)}
			<PersonLine
				{person}
				face={faceOf({ person, profileId: person.profileId })}
				href={`/settings/history/${person.id}`}
				lines={[
					t(noNames[no.by]),
					joined([
						day(no.at),
						no.reason === null ? "" : t(reasonNames[no.reason]),
					]),
				]}
			/>
		{/each}
	</section>
{/if}
{@render blockedList(t("added.meets.no.blocked"), others)}
{#if rows.length + shownBlocks.length === 0}
	<p class="py-8 text-center text-muted-foreground" role="status">
		{t("added.meets.next.none")}
	</p>
{/if}
