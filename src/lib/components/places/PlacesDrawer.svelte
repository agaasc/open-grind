<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import EqualsIcon from "phosphor-svelte/lib/EqualsIcon";
	import GpsFixIcon from "phosphor-svelte/lib/GpsFixIcon";
	import MapTrifoldIcon from "phosphor-svelte/lib/MapTrifoldIcon";
	import PencilSimpleIcon from "phosphor-svelte/lib/PencilSimpleIcon";
	import TrashIcon from "phosphor-svelte/lib/TrashIcon";
	import { flip } from "svelte/animate";
	import { prefersReducedMotion } from "svelte/motion";

	import { GridReorderState } from "#lib/components/shared/grid-reorder-state.svelte.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import { isMobilePlatform } from "#lib/platform/os.ts";
	import type { SavedPlace } from "#lib/places/model.ts";
	import {
		currentPlace,
		savedPlaces,
		whereabouts,
	} from "#lib/places/places.svelte.ts";

	let {
		open = $bindable(),
		locating,
		ongo,
		onreal,
		onmap,
		onchange,
		ondelete,
		onreorder,
	}: {
		open: boolean;
		locating: boolean;
		ongo: (place: SavedPlace) => void;
		onreal: () => void;
		onmap: () => void;
		onchange: (place: SavedPlace) => void;
		ondelete: (place: SavedPlace) => void;
		onreorder: (move: { from: number; to: number }) => void;
	} = $props();

	let editing = $state(false);
	let announcement = $state("");
	$effect(() => {
		if (open) editing = false;
	});

	const places = $derived(savedPlaces());
	const here = $derived(currentPlace());
	const followsPhone = $derived(whereabouts().autoUpdateLocation);
	const gpsAvailable = isMobilePlatform();

	const reorder = new GridReorderState({
		onReorder: (move) => onreorder(move),
		byHandle: true,
	});

	function moveByKey({
		event,
		index,
		name,
	}: {
		event: KeyboardEvent;
		index: number;
		name: string;
	}) {
		const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (step === undefined) return;
		event.preventDefault();
		const to = index + step;
		if (to < 0 || to >= places.length) return;
		onreorder({ from: index, to });
		announcement = t("added.places.moved", {
			place: name,
			position: formatInteger(to + 1),
			total: formatInteger(places.length),
		});
	}

	dismissOnBackGesture({
		active: () => open,
		dismiss: () => (open = false),
	});
</script>

{#snippet words({ name, area, chosen }: SavedPlace & { chosen: boolean })}
	<span class="flex min-w-0 flex-1 flex-col gap-0.5">
		<span
			class={["truncate font-medium", chosen && "text-primary"]}
			translate="no"
		>
			{name}
		</span>
		<span class="truncate text-sm text-muted-foreground">
			{#if area === ""}
				{t("added.places.onMap")}
			{:else}
				<span translate="no">{area}</span>
			{/if}
		</span>
	</span>
{/snippet}

{#snippet check()}
	<span
		aria-hidden="true"
		class="grid size-6.5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
	>
		<CheckIcon weight="bold" class="size-4" />
	</span>
{/snippet}

<Drawer.Root bind:open>
	<Drawer.Content class="mx-auto max-w-160">
		<Drawer.Header class="flex flex-row items-center justify-between">
			<div class="flex-1"></div>
			<Drawer.Title>
				{editing
					? t("added.places.editTitle")
					: t("added.places.title")}
			</Drawer.Title>
			<div class="flex flex-1 justify-end">
				{#if editing || places.length > 0}
					<Button variant="link" onclick={() => (editing = !editing)}>
						{editing
							? t("added.places.done")
							: t("added.places.edit")}
					</Button>
				{/if}
			</div>
		</Drawer.Header>
		<Drawer.Body
			class="flex max-h-[60dvh] flex-col overflow-y-auto px-4 py-1"
			data-autofocus
		>
			{#if editing}
				<ul {@attach reorder.grid} data-vaul-no-drag>
					{#each places as place, index (place.id)}
						<li
							{@attach reorder.cell(index)}
							animate:flip={{
								duration: prefersReducedMotion.current
									? 0
									: 150,
							}}
							class="border-b last:border-b-0"
						>
							<div
								style:transform={reorder.transformFor(index)}
								class={[
									"flex min-h-18 items-center gap-2",
									reorder.from === index &&
										"relative z-10 rounded-2xl bg-secondary",
								]}
							>
								<button
									type="button"
									aria-label={t("added.places.move", {
										place: place.name,
									})}
									class="grid size-11 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground"
									onpointerdown={(event) =>
										reorder.press({ event, index })}
									onpointermove={(event) =>
										reorder.move(event)}
									onpointerup={() => reorder.release()}
									onpointercancel={() => reorder.cancel()}
									onkeydown={(event) =>
										moveByKey({
											...{
												event,
												index,
												name: place.name,
											},
										})}
								>
									<EqualsIcon class="size-5.5" />
								</button>
								{@render words({ ...place, chosen: false })}
								<Button
									variant="secondary"
									size="icon-lg"
									class="size-11 shrink-0 rounded-full"
									aria-label={t("added.places.change", {
										place: place.name,
									})}
									onclick={() => onchange(place)}
								>
									<PencilSimpleIcon class="size-5" />
								</Button>
								<Button
									variant="destructive"
									size="icon-lg"
									class="size-11 shrink-0 rounded-full"
									aria-label={t("added.places.delete", {
										place: place.name,
									})}
									onclick={() => ondelete(place)}
								>
									<TrashIcon class="size-5" />
								</Button>
							</div>
						</li>
					{/each}
				</ul>
				<p class="px-2 py-4 text-center text-sm text-muted-foreground">
					{t("added.places.note")}
				</p>
				<p class="sr-only" aria-live="polite">{announcement}</p>
			{:else}
				{#if gpsAvailable}
					<button
						type="button"
						aria-pressed={followsPhone}
						disabled={locating}
						onclick={onreal}
						class="mb-2 flex min-h-17 w-full items-center gap-3.5 rounded-3xl border px-3.5 py-2 text-start"
					>
						{#if locating}
							<Spinner class="size-6 text-primary" />
						{:else}
							<GpsFixIcon class="size-6 shrink-0 text-primary" />
						{/if}
						<span class="flex min-w-0 flex-1 flex-col gap-0.5">
							<span
								class={[
									"font-medium",
									followsPhone && "text-primary",
								]}
							>
								{t("added.places.real")}
							</span>
							<span class="text-sm text-muted-foreground">
								{t("added.places.realNote")}
							</span>
						</span>
						{#if followsPhone}{@render check()}{/if}
					</button>
				{/if}
				{#each places as place (place.id)}
					{@const chosen = here?.id === place.id}
					<button
						type="button"
						aria-pressed={chosen}
						onclick={() => ongo(place)}
						class="flex min-h-16.5 w-full shrink-0 items-center gap-3 border-b px-3.5 py-2 text-start last:border-b-0"
					>
						{@render words({ ...place, chosen })}
						{#if chosen}{@render check()}{/if}
					</button>
				{/each}
			{/if}
		</Drawer.Body>
		{#if !editing}
			<Drawer.Footer>
				<Button variant="secondary" onclick={onmap}>
					<MapTrifoldIcon class="size-5" />
					{t("added.places.chooseOnMap")}
				</Button>
			</Drawer.Footer>
		{/if}
	</Drawer.Content>
</Drawer.Root>
