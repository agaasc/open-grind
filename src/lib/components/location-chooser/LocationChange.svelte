<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import MapPinIcon from "phosphor-svelte/lib/MapPinIcon";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		preferencesSnapshot,
		setPreferences,
	} from "#lib/app-data/preferences.svelte.ts";
	import {
		insideQuickFilterBar,
		quickFilterChips,
	} from "#lib/components/filters/quick-filter-chips.svelte.ts";
	import LocationChooser from "#lib/components/location-chooser/LocationChooser.svelte";
	import PlaceNameDialog, {
		type PlaceDraft,
	} from "#lib/components/places/PlaceNameDialog.svelte";
	import PlacesDrawer from "#lib/components/places/PlacesDrawer.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { reportLocationFailure } from "#lib/location/location-feedback.ts";
	import { locationRequest } from "#lib/location/location-request.svelte.ts";
	import { decodeGeohash, encodeGeohash } from "#lib/model/geohash.ts";
	import type { SavedPlace, Spot } from "#lib/places/model.ts";
	import {
		currentPlace,
		goTo,
		goToSpot,
		removePlace,
		reorderPlaces,
		savedPlaces,
		savePlace,
		whereabouts,
	} from "#lib/places/places.svelte.ts";

	let { class: className }: { class?: import("svelte/elements").ClassValue } =
		$props();

	const chips = insideQuickFilterBar() ? quickFilterChips() : undefined;
	const TOAST_ID = "saved-places";
	const autoUpdatingId = $props.id();

	let pinPos: { lat: number; lon: number } | undefined = $state();
	let listOpen = $state(false);
	let geoMapPickerOpen = $state(false);
	let nameOpen = $state(false);
	let locating = $state(false);
	let draft = $state<PlaceDraft>({
		...{ id: null, name: "", area: "", lat: 0, lon: 0 },
	});
	/** The map is open for the spot of a place that is saved already. */
	let movingPlace = $state(false);

	const autoUpdateLocation = $derived(
		preferencesSnapshot().autoUpdateLocation,
	);
	const here = $derived(currentPlace());

	async function onSubmit(submission: {
		geohash: string;
		autoUpdateLocation: boolean;
	}) {
		await attempt(() => setPreferences(submission));
	}

	/** Answers whether it worked, and says so when it did not. */
	async function attempt(
		action: () => Promise<void>,
		label = t("common.location.errors.saveFailed"),
	): Promise<boolean> {
		try {
			await action();
			return true;
		} catch (error) {
			console.error(error);
			showErrorToast({ label, error });
			return false;
		}
	}

	function onclick() {
		// It would lie over the list.
		toast.dismiss(TOAST_ID);
		if (savedPlaces().length > 0) listOpen = true;
		else openPicker();
	}

	function openPicker() {
		const geohash = preferencesSnapshot().geohash;
		pinPos = geohash ? decodeGeohash(geohash) : undefined;
		movingPlace = false;
		listOpen = false;
		geoMapPickerOpen = true;
	}

	/** Goes there and offers the way back. */
	async function go({
		there,
		message,
	}: {
		there: () => Promise<void>;
		message: string;
	}) {
		const before = whereabouts();
		if (!(await attempt(there))) return;
		toast.success(message, {
			id: TOAST_ID,
			action: {
				label: t("added.places.undo"),
				onClick: () => void attempt(() => goTo(before)),
			},
		});
	}

	function goToPlace(place: SavedPlace) {
		listOpen = false;
		if (here?.id === place.id) return;
		void go({
			there: () => goToSpot(place),
			message: t("added.places.youAreAt", { place: place.name }),
		});
	}

	async function followPhone() {
		if (autoUpdateLocation) {
			listOpen = false;
			return;
		}
		locating = true;
		const outcome = await locationRequest.run();
		locating = false;
		// Another choice was made, or the list was closed, in the meantime.
		if (!listOpen) return;
		if (outcome.status !== "ok") {
			reportLocationFailure(outcome);
			return;
		}
		listOpen = false;
		await go({
			there: () =>
				goTo({
					geohash: encodeGeohash(outcome.coords),
					autoUpdateLocation: true,
				}),
			message: t("added.places.youAreReal"),
		});
	}

	function nameSpot(spot: Spot) {
		draft = movingPlace
			? { ...draft, ...spot }
			: { ...spot, id: null, name: "" };
		nameOpen = true;
	}

	function changePlace({ id, name, area, lat, lon }: SavedPlace) {
		draft = { id, name, area, lat, lon };
		listOpen = false;
		nameOpen = true;
	}

	function changeSpot() {
		pinPos = { lat: draft.lat, lon: draft.lon };
		movingPlace = true;
		nameOpen = false;
		geoMapPickerOpen = true;
	}

	async function saveDraft({ go: goThere }: { go: boolean }) {
		const { id, area, lat, lon } = draft;
		const place = { name: draft.name.trim(), area, lat, lon };
		const kept = await attempt(
			() => savePlace({ id, place }),
			t("added.places.saveFailed"),
		);
		if (!kept) return;
		nameOpen = false;
		if (goThere)
			await go({
				there: () => goToSpot(place),
				message: t("added.places.youAreAt", { place: place.name }),
			});
		else
			toast.success(t("added.places.saved", { place: place.name }), {
				id: TOAST_ID,
			});
	}

	async function deletePlace(place: SavedPlace) {
		const { id, name, area, lat, lon } = place;
		const label = t("added.places.saveFailed");
		if (!(await attempt(() => removePlace(id), label))) return;
		toast.success(t("added.places.deleted", { place: name }), {
			id: TOAST_ID,
			action: {
				label: t("added.places.undo"),
				onClick: () =>
					void attempt(
						() =>
							savePlace({ id, place: { name, area, lat, lon } }),
						label,
					),
			},
		});
	}
</script>

<div class="relative flex shrink-0">
	<Button
		variant="secondary"
		class={[
			"relative overflow-clip transition-none active:translate-y-px",
			here === null
				? "w-11 *:absolute *:top-1/2 *:left-1/2 *:flex *:-translate-1/2 *:items-center *:justify-center *:gap-1.5"
				: "max-w-44 gap-1.5 ps-3 pe-4",
			className,
		]}
		aria-label={here === null
			? t("browse.locationChange.a11y.change")
			: t("added.places.button", { place: here.name })}
		aria-haspopup="dialog"
		aria-expanded={geoMapPickerOpen || listOpen}
		aria-describedby={autoUpdateLocation ? autoUpdatingId : undefined}
		{onclick}
		{@attach chips?.chip("location")}
	>
		<MapPinIcon
			weight="fill"
			class={here === null ? undefined : "shrink-0 text-primary"}
		/>
		{#if here !== null}
			<span class="truncate" translate="no">{here.name}</span>
		{/if}
	</Button>
	{#if autoUpdateLocation}
		<span
			data-slot="tracking-dot"
			class="pointer-events-none absolute inset-e-1.5 top-1.5 size-1 rounded-full bg-destructive"
		>
			<span id={autoUpdatingId} hidden>
				{t("browse.locationChange.a11y.autoUpdating")}
			</span>
		</span>
	{/if}
</div>
<PlacesDrawer
	bind:open={listOpen}
	{locating}
	ongo={goToPlace}
	onreal={() => void followPhone()}
	onmap={openPicker}
	onchange={changePlace}
	ondelete={(place) => void deletePlace(place)}
	onreorder={(move) =>
		void attempt(() => reorderPlaces(move), t("added.places.saveFailed"))}
/>
<LocationChooser
	{onSubmit}
	bind:open={geoMapPickerOpen}
	bind:pinPos
	onSavePlace={extra("places") ? nameSpot : undefined}
	editing={movingPlace}
/>
<PlaceNameDialog
	bind:open={nameOpen}
	bind:draft
	onsave={(options) => void saveDraft(options)}
	onspot={changeSpot}
/>
