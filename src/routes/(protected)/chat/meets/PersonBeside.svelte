<script lang="ts">
	import type { Snippet } from "svelte";

	import { beside } from "#lib/meets/beside.svelte.ts";
	import { meetsLock } from "#lib/meets/meets.svelte.ts";
	import { scrollsToTopOnStatusBarTap } from "#lib/platform/status-bar-tap.ts";
	import { isMeet } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	/** Someone of the journal, beside the list on a wide screen. */
	let {
		person,
		class: className,
	}: {
		person: Snippet<[string]>;
		class?: import("svelte/elements").ClassValue;
	} = $props();

	$effect(() => {
		beside.room = true;
		return () => (beside.room = false);
	});

	const latest = $derived(
		privateHistory.meetings.find(
			(meeting) => isMeet(meeting) && meeting.people.length > 0,
		)?.people[0] ?? privateHistory.people.find((one) => !one.archived)?.id,
	);
	/** Someone deleted meanwhile is not there any more. */
	const shown = $derived(
		[beside.chosen, latest].find(
			(id) =>
				typeof id === "string" &&
				privateHistory.personById(id) !== null,
		) ?? null,
	);
	$effect(() => {
		beside.shown = shown;
	});
</script>

{#if meetsLock.open && shown !== null}
	{#key shown}
		<div
			data-slot="person-beside"
			class={[
				"@container h-full overflow-y-auto overscroll-contain",
				className,
			]}
			{@attach scrollsToTopOnStatusBarTap}
		>
			{@render person(shown)}
		</div>
	{/key}
{/if}
