<script lang="ts">
	import MapPinIcon from "phosphor-svelte/lib/MapPinIcon";

	import { cities } from "#lib/cities/cities.svelte.ts";
	import { type CityChoice, usedCities } from "#lib/cities/model.ts";
	import { t } from "#lib/i18n/index.ts";

	/** What the button of the filter says: the city, once one is chosen. */
	let { choice }: { choice: CityChoice } = $props();

	const chosen = $derived(
		choice === null
			? undefined
			: usedCities(cities()).find(({ key }) => key === choice),
	);
</script>

{#if chosen}
	<MapPinIcon weight="fill" />
	<span class="max-w-40 truncate" translate="no">{chosen.city.name}</span>
{:else if choice !== null}
	{t("added.city.noCity")}
{:else}
	{t("added.city.title")}
{/if}
