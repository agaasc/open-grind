<script lang="ts">
	import { onDestroy } from "svelte";

	import { getGenders } from "#lib/api/users/genders.ts";
	import { getProfile } from "#lib/api/users/profiles.ts";
	import { getPronouns } from "#lib/api/users/pronouns.ts";
	import { getFavoriteNote } from "#lib/api/users/favorites.ts";
	import { getTags } from "#lib/api/users/tags.ts";
	import { detailsFromChat } from "#lib/details/open-details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import { goneProfile } from "../../../../profile/[profileId]/gone-profile";
	import ProfileFormSkeleton from "../../profile/ProfileFormSkeleton.svelte";
	import DetailsForm from "./DetailsForm.svelte";

	const { data, params }: import("./$types").PageProps = $props();

	const quote = detailsFromChat.quote;
	onDestroy(() => (detailsFromChat.quote = null));

	/** As Grindr has him, or as this device last saw him. */
	async function find(profileId: number): Promise<Profile> {
		try {
			return await getProfile(profileId);
		} catch (error) {
			const saved = savedProfiles.of(profileId);
			const known =
				saved &&
				goneProfile({ saved, ourProfileId: data.ourProfileId });
			if (!known) throw error;
			return known;
		}
	}

	/** Without the lists the rest can still be set. */
	const orNone = <T,>(list: Promise<T[]>): Promise<T[]> =>
		list.catch((error: unknown) => {
			console.error(error);
			return [];
		});

	async function load(profileId: number) {
		const [profile, genders, pronouns, tags] = await Promise.all([
			find(profileId),
			orNone(getGenders()),
			orNone(getPronouns()),
			orNone(getTags()),
		]);
		const note = profile.isFavorite
			? await getFavoriteNote({ profileId }).catch(() => null)
			: null;
		return { profile, genders, pronouns, tags, note: note?.notes ?? "" };
	}

	const loading = $derived(load(Number(params.profileId)));
</script>

{#await loading}
	<ProfileFormSkeleton />
{:then { profile, genders, pronouns, tags, note }}
	{#key profile.profileId}
		<DetailsForm
			{...{ profile, genders, pronouns, tags, note, quote }}
			ourProfileId={data.ourProfileId}
		/>
	{/key}
{:catch}
	<p class="px-1 py-8 text-center text-destructive">
		{t("added.details.noProfile")}
	</p>
{/await}
