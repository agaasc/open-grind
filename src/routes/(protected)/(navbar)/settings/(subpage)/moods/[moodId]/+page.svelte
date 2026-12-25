<script lang="ts">
	import { page } from "$app/state";

	import { refreshFeatureFlags } from "#lib/api/feature-flags-state.svelte.ts";
	import { getProfile } from "#lib/api/users/profiles.ts";
	import { getTags } from "#lib/api/users/tags.ts";
	import { t } from "#lib/i18n/index.ts";
	import { looksOf } from "#lib/moods/model.ts";
	import { moodsOf } from "#lib/moods/moods.svelte.ts";
	import ProfileFormSkeleton from "../../profile/ProfileFormSkeleton.svelte";
	import MoodForm from "./MoodForm.svelte";

	const { data }: import("./$types").PageProps = $props();

	const moodId = $derived(page.params.moodId);

	async function load(profileId: number) {
		const [profile, tags] = await Promise.all([
			getProfile(profileId),
			getTags().catch((error) => {
				console.error("Failed to load tags", error);
				return [];
			}),
			refreshFeatureFlags(),
		]);
		const saved = moodsOf(profileId).find(({ id }) => id === moodId);
		return { current: looksOf(profile), profile, tags, saved };
	}

	const loading = $derived(load(data.ourProfileId));
</script>

{#await loading}
	<ProfileFormSkeleton />
{:then { profile, tags, saved, current }}
	<MoodForm
		{tags}
		{current}
		medias={profile.medias}
		saved={saved ?? null}
		ourProfileId={data.ourProfileId}
	/>
{:catch}
	<p class="px-1 py-8 text-center text-destructive">
		{t("added.moods.loadFailed")}
	</p>
{/await}
