<script lang="ts">
	import MapPinIcon from "phosphor-svelte/lib/MapPinIcon";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { cityOf, setCity } from "#lib/cities/cities.svelte.ts";
	import type { City } from "#lib/cities/model.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import CitySearch from "./CitySearch.svelte";

	let {
		profile,
	}: { profile: Pick<Profile, "profileId" | "displayName" | "medias"> } =
		$props();

	let open = $state(false);
	const city = $derived(cityOf(profile.profileId));
	/** All of a region hardly fits, and it ends with the country. */
	const country = $derived(city?.region.split(", ").at(-1) ?? "");

	async function save(chosen: City | null) {
		await setCity({
			profile: {
				profileId: profile.profileId,
				name: profile.displayName,
				photo: profile.medias[0]?.mediaHash ?? null,
			},
			city: chosen,
		});
	}

	async function change(chosen: City | null) {
		const before = city;
		const failed = (error: unknown) => {
			console.error(error);
			showErrorToast({ label: t("added.city.saveFailed"), error });
		};
		try {
			await save(chosen);
			toast.success(
				chosen === null
					? t("added.city.removed")
					: t("added.city.set", { city: chosen.name }),
				{
					action: {
						label: t("added.city.undo"),
						onClick: () => void save(before).catch(failed),
					},
				},
			);
		} catch (error) {
			failed(error);
		}
	}
</script>

<button
	type="button"
	data-slot="profile-city"
	aria-label={city === null
		? undefined
		: t("added.city.change", {
				city: [city.name, city.region].filter(Boolean).join(", "),
			})}
	onclick={() => (open = true)}
	class={[
		"flex min-h-11 max-w-full items-center gap-2 rounded-full ps-3.5 pe-4.5 text-primary",
		city === null
			? "border-[1.5px] border-dashed border-primary font-medium"
			: "bg-primary/15 font-semibold",
	]}
>
	<MapPinIcon
		weight={city === null ? "bold" : "fill"}
		class="size-5 shrink-0"
	/>
	{#if city === null}
		{t("added.city.add")}
	{:else}
		<!-- The name comes first when there is little room. -->
		<span class="max-w-full shrink-0 truncate" translate="no">
			{city.name}
		</span>
		{#if city.region !== ""}
			<span
				class="min-w-0 truncate font-normal opacity-80"
				translate="no"
			>
				{country}
			</span>
		{/if}
	{/if}
</button>

<CitySearch
	bind:open
	title={profile.displayName
		? t("added.city.ask", { name: profile.displayName })
		: t("added.city.askUnnamed")}
	current={city}
	onchoose={(chosen) => void change(chosen)}
/>
