<script lang="ts">
	import { untrack } from "svelte";

	import {
		preferencesLoaded,
		preferencesSnapshot,
	} from "#lib/app-data/preferences.svelte.ts";
	import Button from "#lib/components/ui/button/button.svelte";
	import { Label } from "#lib/components/ui/label/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { Switch } from "#lib/components/ui/switch/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { autoLocation } from "#lib/location/auto-location.ts";
	import { reportLocationFailure } from "#lib/location/location-feedback.ts";
	import { locationRequest } from "#lib/location/location-request.svelte.ts";
	import { encodeGeohash } from "#lib/model/geohash.ts";
	import { areaOf, type FoundPlace, type Spot } from "#lib/places/model.ts";
	import { isMobilePlatform } from "#lib/platform/os.ts";
	import { PIN_ZOOM } from "./constants";
	import GeoMapPicker from "./GeoMapPicker.svelte";

	let {
		onSubmit,
		open = $bindable(),
		pinPos = $bindable(),
		onSavePlace,
		editing = false,
	}: {
		onSubmit: (submission: {
			geohash: string;
			autoUpdateLocation: boolean;
		}) => void;
		open: boolean;
		pinPos?: { lat: number; lon: number } | undefined;
		/** Offers to keep the spot under a name. */
		onSavePlace?: ((spot: Spot) => void) | undefined;
		/** Only another spot for a place that is saved already. */
		editing?: boolean;
	} = $props();

	const gpsAvailable = isMobilePlatform();

	let pendingAutoUpdate = $state<boolean | null>(null);
	const autoUpdateLocation = $derived(
		!editing &&
			(pendingAutoUpdate ?? preferencesSnapshot().autoUpdateLocation),
	);

	let found: FoundPlace | null = null;

	async function setAutoUpdateLocation(enabled: boolean) {
		pendingAutoUpdate = enabled;
		if (!enabled) {
			locationRequest.abort();
			return;
		}
		const outcome = await locationRequest.run();
		if (outcome.status === "ok" || outcome.status === "aborted") return;
		pendingAutoUpdate = false;
		reportLocationFailure(outcome);
	}

	const fix = $derived(locationRequest.lastFix);
	$effect(() => {
		if (!autoUpdateLocation || !fix) return;
		pinPos = { lat: fix.lat, lon: fix.lon };
	});

	$effect(() => {
		if (!open) return;
		pendingAutoUpdate = null;
		found = null;
		autoLocation.suspend();
		// untracked: a tracked read of the request's pending state would re-run
		// this effect and abort the fetch it just started
		untrack(() => void autoLocation.refreshStaleFix());
		return () => {
			locationRequest.abort();
			autoLocation.resume();
		};
	});

	function onSubmitPin() {
		if (!pinPos) return;
		const geohash = encodeGeohash({ lat: pinPos.lat, lon: pinPos.lon });
		const submission = { geohash, autoUpdateLocation };
		open = false;
		void onSubmit(submission);
	}

	function savePlace() {
		if (!pinPos) return;
		const { lat, lon } = pinPos;
		open = false;
		onSavePlace?.({ lat, lon, area: areaOf({ found, pin: pinPos }) });
	}
</script>

{#snippet mapPicker()}
	<GeoMapPicker
		bind:pinPos
		initialView={pinPos ? { ...pinPos, zoom: PIN_ZOOM } : undefined}
		locked={autoUpdateLocation}
		onfound={(place) => (found = place)}
	/>
{/snippet}
{#snippet saveButton()}
	{#if onSavePlace && !autoUpdateLocation}
		<Button disabled={!pinPos} onclick={savePlace}>
			{editing ? t("added.places.useSpot") : t("added.places.savePlace")}
		</Button>
		{#if !editing}
			<Button
				variant="secondary"
				disabled={!pinPos}
				onclick={onSubmitPin}
			>
				{t("added.places.useOnce")}
			</Button>
		{/if}
	{:else}
		{@render plainSaveButton()}
	{/if}
{/snippet}
{#snippet plainSaveButton()}
	<Button type="submit" disabled={!pinPos} onclick={onSubmitPin}>
		{t("common.actions.save")}
	</Button>
{/snippet}
{#snippet trackGpsAutomaticallySwitcher(opts?: {
	class: import("svelte/elements").ClassValue;
})}
	<Label for="track-gps-automatically" class={["px-3 py-1", opts?.class]}>
		<Switch
			id="track-gps-automatically"
			disabled={!preferencesLoaded()}
			data-autofocus={autoUpdateLocation || undefined}
			bind:checked={
				() => autoUpdateLocation,
				(newValue: boolean) => void setAutoUpdateLocation(newValue)
			}
		/>
		<span class="min-w-0 py-1 leading-snug">
			{t("browse.locationChooser.autoUpdate")}
		</span>
	</Label>
{/snippet}
<ResponsiveDialog.Root bind:open>
	{#snippet children({ desktop })}
		<ResponsiveDialog.Content
			class="flex flex-col"
			dialogClass="h-[calc(var(--screen-safe)-4rem)] sm:max-w-200"
			drawerClass="mt-0! mb-(--safe-area-bottom) h-full!"
			data-autofocus
		>
			<ResponsiveDialog.Header class="sr-only">
				<ResponsiveDialog.Title>
					{t("browse.locationChooser.a11y.title")}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{t("browse.locationChooser.a11y.description")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<div
				class={[
					"h-full touch-manipulation overflow-clip rounded-lg",
					{ "flex-1": desktop, "mt-4 mb-2": !desktop },
				]}
				data-vaul-no-drag
			>
				{@render mapPicker()}
			</div>
			<ResponsiveDialog.Footer
				dialogClass={{ "sm:justify-between": gpsAvailable }}
				drawerClass="pt-2"
			>
				{#if gpsAvailable && !editing}
					{@render trackGpsAutomaticallySwitcher({
						class: desktop ? "-ms-3" : "-ms-2.75",
					})}
				{/if}
				{@render saveButton()}
			</ResponsiveDialog.Footer>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
