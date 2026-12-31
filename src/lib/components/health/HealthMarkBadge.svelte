<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import WarningIcon from "phosphor-svelte/lib/WarningIcon";

	import { healthMarks } from "#lib/health/marks.svelte.ts";
	import { t } from "#lib/i18n/index.ts";

	/** Whether he still has to hear of a test, or said something himself. */
	let {
		profileId,
		iconOnly = false,
	}: {
		profileId: number | null | undefined;
		/** Where his name needs the room. */
		iconOnly?: boolean;
	} = $props();
	const mark = $derived(healthMarks.of(profileId));
	const told = $derived(healthMarks.toldBy(profileId));
</script>

{#snippet badge(isDone: boolean, text: string)}
	<span
		data-slot="health-mark"
		role="img"
		aria-label={text}
		class={[
			"inline-flex shrink-0 items-center gap-1 rounded-full text-xs font-semibold",
			iconOnly ? "p-1.5" : "px-2 py-0.5",
			isDone ? "bg-green-900 text-green-200" : "bg-red-950 text-red-200",
		]}
	>
		{#if isDone}
			<CheckIcon
				weight="bold"
				class={iconOnly ? "size-4" : "size-3"}
				aria-hidden="true"
			/>
		{:else}
			<WarningIcon
				weight="fill"
				class={iconOnly ? "size-4" : "size-3"}
				aria-hidden="true"
			/>
		{/if}
		{iconOnly ? "" : text}
	</span>
{/snippet}

{#if mark?.kind === "inform"}
	{@render badge(false, t("added.health.mark.inform"))}
{:else if told !== null}
	{@render badge(false, t("added.health.mark.told"))}
{:else if mark?.kind === "informed"}
	{@render badge(true, t("added.health.mark.informed"))}
{/if}
