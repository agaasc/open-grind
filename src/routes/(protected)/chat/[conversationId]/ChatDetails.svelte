<script lang="ts">
	import { toast } from "svelte-sonner";

	import { getFavoriteNote } from "#lib/api/users/favorites.ts";
	import { getProfile } from "#lib/api/users/profiles.ts";
	import DetailsSheet from "#lib/components/details/DetailsSheet.svelte";
	import { detailsFromChat } from "#lib/details/open-details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { savedProfiles } from "#lib/saved-profiles/saved-profiles.svelte.ts";
	import { goneProfile } from "../../(navbar)/profile/[profileId]/gone-profile";

	let {
		profileId,
		ourProfileId,
	}: { profileId: number; ourProfileId: number } = $props();

	let profile = $state.raw<Profile | null>(null);
	let note = $state<string | null>(null);

	async function load(id: number): Promise<Profile | null> {
		try {
			return await getProfile(id);
		} catch (error) {
			console.warn(error);
			const saved = savedProfiles.of(id);
			return saved && goneProfile({ saved, ourProfileId });
		}
	}

	$effect(() => {
		if (!detailsFromChat.open || profile?.profileId === profileId) return;
		let left = false;
		void load(profileId).then(async (loaded) => {
			if (left) return;
			if (loaded === null) {
				detailsFromChat.open = false;
				toast.error(t("added.details.noProfile"));
				return;
			}
			profile = loaded;
			note = null;
			if (!loaded.isFavorite) return;
			const written = await getFavoriteNote({ profileId }).catch(
				() => null,
			);
			if (!left) note = written?.notes ?? null;
		});
		return () => (left = true);
	});

	$effect(() => () => {
		detailsFromChat.open = false;
		detailsFromChat.quote = null;
	});
</script>

{#if profile !== null && profile.profileId === profileId}
	<DetailsSheet
		bind:open={detailsFromChat.open}
		{profile}
		{ourProfileId}
		{note}
		quote={detailsFromChat.quote}
	/>
{/if}
