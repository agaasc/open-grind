<script lang="ts">
	import {
		formatClockTime,
		formatDate,
		formatList,
	} from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		doerNames,
		protectionNames,
		typeNames,
	} from "#lib/private-history/describe.ts";
	import { doers, type Meeting } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import Stars from "./Stars.svelte";
	import TypeIcon from "./TypeIcon.svelte";

	let {
		meeting,
		personId = null,
		onclick,
	}: {
		meeting: Meeting;
		/** Whose list this is, or null in the calendar, which names everyone. */
		personId?: string | null;
		onclick: () => void;
	} = $props();

	const day = $derived(
		formatDate({ date: new Date(meeting.at), preset: "monthDayYear" }),
	);
	const names = $derived(
		meeting.people
			.filter((id) => id !== personId)
			.map(
				(id) =>
					privateHistory.personById(id)?.name ||
					t("added.private.with.unnamed"),
			),
	);
	const several = $derived(meeting.people.length + meeting.unknownPeople > 1);
	const DOERS = $derived(doerNames(several));
	const others = $derived(
		meeting.unknownPeople > 0
			? t("added.private.with.others", { count: meeting.unknownPeople })
			: "",
	);
</script>

<button
	type="button"
	class="flex w-full flex-col gap-1 py-3 text-start text-sm"
	aria-label={t("added.private.history.edit", { date: day })}
	{onclick}
>
	<span class="flex items-center justify-between gap-2">
		<span class="min-w-0 truncate font-semibold">
			{#if personId === null && names.length > 0}
				<span translate="no">{formatList(names)}</span>
			{:else if personId === null}
				{others}
			{:else}
				{day}
			{/if}
		</span>
		{#if meeting.stars > 0}
			<Stars stars={meeting.stars} />
		{/if}
	</span>
	{#if meeting.type !== "hookup"}
		<span
			class="flex items-center gap-1.5 self-start rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold"
		>
			<TypeIcon type={meeting.type} class="size-3.5" />
			{t(typeNames[meeting.type])}
		</span>
	{/if}
	{#if meeting.protection !== null}
		<span
			class={[
				"self-start rounded-full px-2.5 py-0.5 text-xs font-semibold",
				{
					"bg-sky-950 text-sky-200": meeting.protection === "condom",
					"bg-orange-950 text-orange-200":
						meeting.protection === "none",
					"bg-muted text-foreground":
						meeting.protection === "notNeeded",
				},
			]}
		>
			{t(protectionNames[meeting.protection])}
		</span>
	{/if}
	{#if personId !== null && names.length > 0}
		<span>
			<span class="text-muted-foreground">
				{t("added.private.with.title")}
			</span>
			<span translate="no">{formatList(names)}</span>
		</span>
	{/if}
	{#if others !== "" && (personId !== null || names.length > 0)}
		<span class="text-muted-foreground">{others}</span>
	{/if}
	{#each doers as doer (doer)}
		{#if meeting.did[doer].length > 0}
			<span>
				{#if meeting.type === "hookup"}
					<span class="text-muted-foreground">
						{t(DOERS[doer])}
					</span>
				{/if}
				<span translate="no">{formatList(meeting.did[doer])}</span>
			</span>
		{/if}
	{/each}
	<span class="text-xs text-muted-foreground" translate="no">
		{[meeting.place, meeting.address, formatClockTime(meeting.at)]
			.filter((part) => part !== "")
			.join(", ")}
	</span>
	{#if meeting.note !== ""}
		<span class="line-clamp-3 wrap-anywhere" translate="no"
			>{meeting.note}</span
		>
	{/if}
</button>
