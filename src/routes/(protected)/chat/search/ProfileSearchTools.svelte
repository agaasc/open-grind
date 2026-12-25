<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.ts";
	import { gridState } from "#lib/grid/grid-state.svelte.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		ABOUT_TEXTS_PER_TAP,
		aboutTexts,
	} from "#lib/search/about-texts.svelte.ts";
	import type { Person } from "#lib/search/find.ts";

	let { people }: { people: Person[] } = $props();

	const names = $derived(people.filter(({ name }) => name !== "").length);
	const unread = $derived(
		people
			.filter(({ id }) => !aboutTexts.has(id))
			.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))
			.map(({ id }) => id),
	);
	const nextAbouts = $derived(Math.min(unread.length, ABOUT_TEXTS_PER_TAP));
	let asked = $state(0);

	const gridStarted = $derived(gridState.profiles.length > 0);
	const failed = $derived(
		aboutTexts.failed || gridState.paging.failure !== null,
	);

	function loadAbouts() {
		asked = nextAbouts;
		void aboutTexts.load(unread);
	}

	function loadProfiles() {
		if (gridState.paging.failure !== null) gridState.paging.retry();
		else void gridState.paging.run();
	}
</script>

<div
	data-slot="profile-search-tools"
	class="mt-2 flex flex-col gap-3 rounded-2xl bg-card p-4 text-sm"
>
	<p>
		{t("added.search.profiles.searched", {
			names: formatInteger(names),
			abouts: formatInteger(aboutTexts.size),
		})}
	</p>
	{#if aboutTexts.loading}
		<p role="status" class="text-muted-foreground">
			{t("added.search.profiles.loadingAbouts", {
				loaded: formatInteger(aboutTexts.loadedNow),
				number: formatInteger(asked),
			})}
		</p>
		<Button variant="secondary" onclick={() => aboutTexts.stop()}>
			{t("added.search.profiles.stop")}
		</Button>
	{:else if nextAbouts > 0}
		<Button onclick={loadAbouts}>
			{t("added.search.profiles.loadAbouts", {
				number: formatInteger(nextAbouts),
			})}
		</Button>
	{/if}
	{#if !gridStarted}
		<p class="text-muted-foreground">
			{t("added.search.profiles.openBrowse")}
		</p>
	{:else if gridState.nextPage !== null}
		<Button
			variant="secondary"
			disabled={gridState.paging.running}
			onclick={loadProfiles}
		>
			{t("added.search.profiles.loadProfiles")}
		</Button>
	{/if}
	{#if failed}
		<p role="alert" class="text-destructive">
			{t("added.search.profiles.failed")}
		</p>
	{/if}
</div>
