<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import MagnifyingGlassIcon from "phosphor-svelte/lib/MagnifyingGlassIcon";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import { cities, setCityForAll } from "#lib/cities/cities.svelte.ts";
	import {
		EVERYONE_WITHIN_METRES,
		nearestCities,
		peopleForCity,
	} from "#lib/cities/everyone.ts";
	import { type City, cityKey } from "#lib/cities/model.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import type { GridProfile } from "#lib/grid/grid.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { decodeGeohash } from "#lib/model/geohash.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import { formatDistance } from "#lib/util/units.ts";
	import CitySearch from "./CitySearch.svelte";

	let {
		open = $bindable(),
		profiles,
	}: { open: boolean; profiles: readonly GridProfile[] } = $props();

	const SUGGESTED = 3;

	let searching = $state(false);
	let busy = $state(false);
	let found = $state.raw<City | null>(null);
	let chosenKey = $state<string | null>(null);

	const preferences = $derived(preferencesSnapshot());
	const { people, having, further, unknown } = $derived(
		peopleForCity({ profiles, cities: cities() }),
	);
	const suggested = $derived.by(() => {
		const { geohash } = preferences;
		if (geohash === null) return [];
		return nearestCities({
			...{ cities: cities(), from: decodeGeohash(geohash) },
		}).slice(0, SUGGESTED);
	});
	const options = $derived([
		...(found === null ||
		suggested.some(({ city }) => cityKey(city) === cityKey(found!))
			? []
			: [{ city: found, metres: null }]),
		...suggested,
	]);
	// Only a city he is really in is chosen from the start.
	const nearest = $derived(
		suggested.find(({ metres }) => metres <= EVERYONE_WITHIN_METRES),
	);
	const chosen = $derived.by(() => {
		const key = chosenKey ?? (nearest ? cityKey(nearest.city) : null);
		return options.find(({ city }) => cityKey(city) === key)?.city ?? null;
	});
	const distance = (metres: number) =>
		formatDistance(metres, preferences.units);

	$effect(() => {
		if (open) return;
		found = null;
		chosenKey = null;
	});

	dismissOnBackGesture({
		active: () => open && !searching,
		dismiss: () => (open = false),
	});

	const failed = (error: unknown) => {
		console.error(error);
		showErrorToast({ label: t("added.city.saveFailed"), error });
	};

	async function apply(city: City) {
		const given = people;
		busy = true;
		try {
			await setCityForAll({ people: given, city });
			open = false;
			toast.success(
				t("added.cityForAll.done", {
					city: city.name,
					count: given.length,
				}),
				{
					action: {
						label: t("added.city.undo"),
						onClick: () =>
							void setCityForAll({
								people: given,
								city: null,
							}).catch(failed),
					},
				},
			);
		} catch (error) {
			failed(error);
		} finally {
			busy = false;
		}
	}
</script>

<Drawer.Root bind:open>
	<Drawer.Content class="mx-auto max-w-160">
		<Drawer.Header>
			<Drawer.Title>{t("added.cityForAll.title")}</Drawer.Title>
		</Drawer.Header>
		<Drawer.Body
			class="flex max-h-[65dvh] flex-col gap-4 overflow-y-auto px-4 py-1"
			data-autofocus
		>
			<section class="flex flex-col">
				{#if suggested.length > 0}
					<h3 class="px-1 pb-1 text-sm text-muted-foreground">
						{t("added.cityForAll.nearest")}
					</h3>
				{/if}
				{#each options as { city, metres } (cityKey(city))}
					{@const picked =
						chosen !== null && cityKey(chosen) === cityKey(city)}
					<button
						type="button"
						aria-pressed={picked}
						onclick={() => (chosenKey = cityKey(city))}
						class="flex min-h-15 w-full items-center gap-3 border-b px-2 py-2 text-start"
					>
						<span class="flex min-w-0 flex-1 flex-col">
							<span class="truncate font-medium" translate="no">
								{city.name}
							</span>
							{#if city.region !== ""}
								<span
									class="truncate text-sm text-muted-foreground"
									translate="no"
								>
									{city.region}
								</span>
							{/if}
						</span>
						{#if metres !== null}
							<span class="text-muted-foreground">
								{distance(metres)}
							</span>
						{/if}
						<span
							aria-hidden="true"
							class={[
								"grid size-6.5 shrink-0 place-items-center rounded-full",
								picked
									? "bg-primary text-primary-foreground"
									: "border-2 border-muted-foreground/60",
							]}
						>
							{#if picked}
								<CheckIcon weight="bold" class="size-4" />
							{/if}
						</span>
					</button>
				{/each}
				<Button
					variant="ghost"
					class="h-13 justify-start gap-3 px-2"
					onclick={() => (searching = true)}
				>
					<MagnifyingGlassIcon class="size-5" />
					{t("added.cityForAll.search")}
				</Button>
			</section>
			<div class="flex flex-col gap-1 rounded-2xl bg-secondary/50 p-4">
				<p class="font-medium" role="status">
					{chosen === null
						? t("added.cityForAll.people", {
								count: people.length,
							})
						: t("added.cityForAll.get", {
								count: people.length,
								city: chosen.name,
							})}
				</p>
				<p class="text-sm text-muted-foreground">
					{t("added.cityForAll.who")}
				</p>
				<p class="text-sm text-muted-foreground">
					{t("added.cityForAll.left", {
						having: formatInteger(having),
						further: formatInteger(further),
						unknown: formatInteger(unknown),
					})}
				</p>
			</div>
		</Drawer.Body>
		<Drawer.Footer>
			<Button
				size="lg"
				disabled={chosen === null || people.length === 0 || busy}
				aria-busy={busy}
				onclick={() => chosen && void apply(chosen)}
			>
				{t("added.cityForAll.apply", { count: people.length })}
			</Button>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>

<CitySearch
	bind:open={searching}
	title={t("added.cityForAll.title")}
	current={null}
	onchoose={(city) => {
		if (city === null) return;
		found = city;
		chosenKey = cityKey(city);
	}}
/>
