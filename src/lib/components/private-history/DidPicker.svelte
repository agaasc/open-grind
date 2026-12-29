<script lang="ts">
	import { toast } from "svelte-sonner";

	import { t } from "#lib/i18n/index.ts";
	import type { MeetingKind } from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import ChoiceChips from "./ChoiceChips.svelte";
	import GrowingChips from "./GrowingChips.svelte";

	/** What they did, in one list, whoever did it. */
	let {
		did = $bindable(),
		what,
	}: { did: string[]; what: readonly MeetingKind[] } = $props();

	const settings = $derived(privateHistory.settings);
	/** Keeps tags on offer that were removed from the settings since. */
	const others = $derived.by(() => {
		const listed = new Set([
			...settings.tagGroups.flatMap(({ tags }) => tags),
			...settings.dateTags,
		]);
		return did.filter((tag) => !listed.has(tag));
	});

	const toggle = (tag: string) =>
		(did = did.includes(tag)
			? did.filter((other) => other !== tag)
			: [...did, tag]);

	function add(change: Parameters<typeof privateHistory.updateSettings>[0]) {
		privateHistory.updateSettings(change).catch((error: unknown) => {
			console.error(error);
			toast.error(t("added.private.errors.saveFailed"));
		});
	}
</script>

{#if what.includes("date")}
	<div class="flex flex-col gap-2">
		<h4 class="px-1 text-sm text-muted-foreground">
			{t("added.private.type.date")}
		</h4>
		<GrowingChips
			label={t("added.private.type.date")}
			names={settings.dateTags}
			selected={did.filter((tag) => settings.dateTags.includes(tag))}
			onToggle={toggle}
			onAdd={(tag) => add({ dateTags: [...settings.dateTags, tag] })}
		/>
	</div>
{/if}
{#if what.includes("sex")}
	{#each settings.tagGroups as { name, tags } (name)}
		<div class="flex flex-col gap-2">
			<h4 class="px-1 text-sm text-muted-foreground" translate="no">
				{name}
			</h4>
			<ChoiceChips
				label={name}
				options={tags.map((tag) => ({ value: tag, name: tag }))}
				selected={did}
				onToggle={toggle}
			/>
		</div>
	{/each}
{/if}
{#if others.length > 0}
	<ChoiceChips
		label={t("added.private.type.did")}
		options={others.map((tag) => ({ value: tag, name: tag }))}
		selected={did}
		onToggle={toggle}
	/>
{/if}
