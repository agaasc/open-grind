<script lang="ts">
	import MapPinIcon from "phosphor-svelte/lib/MapPinIcon";

	import { getPlaces } from "#lib/api/browse/location.ts";
	import { cities } from "#lib/cities/cities.svelte.ts";
	import {
		type City,
		cityKey,
		placeToCity,
		usedCities,
	} from "#lib/cities/model.ts";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { t } from "#lib/i18n/index.ts";

	const USED_SHOWN = 12;
	const FOUND_SHOWN = 8;

	let {
		open = $bindable(),
		name,
		current,
		onchoose,
	}: {
		open: boolean;
		name: string | null;
		current: City | null;
		onchoose: (city: City | null) => void;
	} = $props();

	let query = $state("");
	let found = $state.raw<City[] | null>(null);
	let failure = $state.raw<unknown>(null);
	let searching = $state(false);
	let attempt = $state(0);

	$effect(() => {
		if (open) query = "";
	});

	const used = $derived(
		open
			? usedCities(cities())
					.toSorted((a, b) => b.people.length - a.people.length)
					.slice(0, USED_SHOWN)
			: [],
	);

	$effect(() => {
		void attempt;
		const placeName = query.trim();
		found = null;
		failure = null;
		const long = placeName.length >= 2;
		searching = long;
		if (!long) return;
		let current = true;
		// Typed letter by letter, only the last one is worth asking for.
		const timer = setTimeout(() => {
			getPlaces({ query: placeName })
				.then(({ places }) => {
					if (!current) return;
					const byKey = new Map(
						places
							.toSorted((a, b) => b.importance - a.importance)
							.map(placeToCity)
							.reverse()
							.map((city) => [cityKey(city), city]),
					);
					found = [...byKey.values()].reverse().slice(0, FOUND_SHOWN);
				})
				.catch((error: unknown) => {
					console.error(error);
					if (current) failure = error;
				})
				.finally(() => {
					if (current) searching = false;
				});
		}, 350);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});

	function choose(city: City | null) {
		open = false;
		onchoose(city);
	}
</script>

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[85dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{name
						? t("added.city.ask", { name })
						: t("added.city.askUnnamed")}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-72 flex-col gap-4 overflow-y-auto pt-1 pb-4"
				drawerClass="px-4"
			>
				<Input
					type="search"
					bind:value={query}
					aria-label={t("added.city.search")}
					placeholder={t("added.city.search")}
					autocomplete="off"
					maxlength={100}
				/>
				{#if searching}
					<Spinner class="mx-auto my-4 size-7" />
				{:else if failure}
					<ApiErrorDisplay
						error={failure}
						onRetry={() => (attempt += 1)}
					/>
				{:else if found !== null}
					<ul class="flex flex-col" data-slot="city-results">
						{#each found as city (cityKey(city))}
							<li class="border-b last:border-b-0">
								<Button
									variant="ghost"
									class="h-auto min-h-14 w-full flex-col items-start justify-center gap-0.5 px-3 py-2 text-start"
									onclick={() => choose(city)}
								>
									<span
										class="max-w-full truncate"
										translate="no"
									>
										{city.name}
									</span>
									{#if city.region !== ""}
										<span
											class="max-w-full truncate text-sm font-normal text-muted-foreground"
											translate="no"
										>
											{city.region}
										</span>
									{/if}
								</Button>
							</li>
						{:else}
							<li class="px-3 py-4 text-sm text-muted-foreground">
								{t("added.city.none")}
							</li>
						{/each}
					</ul>
				{/if}
				{#if used.length > 0}
					<section class="flex flex-col gap-2">
						<h3
							class="px-1 text-sm font-medium text-muted-foreground"
						>
							{t("added.city.used")}
						</h3>
						<div class="flex flex-wrap gap-2">
							{#each used as { key, city } (key)}
								<Button
									variant="secondary"
									class="h-11 max-w-full rounded-full px-4"
									onclick={() => choose(city)}
								>
									<span class="truncate" translate="no">
										{city.name}
									</span>
								</Button>
							{/each}
						</div>
					</section>
				{/if}
				{#if current !== null}
					<Button
						variant="outline"
						size="lg"
						onclick={() => choose(null)}
					>
						<MapPinIcon />
						{t("added.city.remove", { city: current.name })}
					</Button>
				{/if}
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
