<script lang="ts">
	import StarIcon from "phosphor-svelte/lib/StarIcon";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		addFavoriteUser,
		removeFavoriteUser,
	} from "#lib/api/users/favorites.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { reachingProfile } from "#lib/grid/profile-reach.ts";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import StatusButton from "../private/StatusButton.svelte";

	let {
		profileId,
		isFavorite,
		onFavorite,
		profile = null,
	}: {
		profileId: number;
		isFavorite: boolean;
		onFavorite: (isFavorite: boolean) => void;
		profile?: Profile | null;
	} = $props();

	let submitting = $state(false);

	async function toggle() {
		if (submitting) return;
		submitting = true;

		try {
			if (isFavorite) {
				await removeFavoriteUser({ profileId });
				onFavorite(false);
			} else {
				await reachingProfile({
					profileId,
					request: () => addFavoriteUser({ profileId }),
				});
				onFavorite(true);
			}
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: isFavorite
					? t("profile.topNav.favorite.errors.removeFailed")
					: t("profile.topNav.favorite.errors.addFailed"),
				error,
			});
		} finally {
			submitting = false;
		}
	}
</script>

{#if privateHistory.open && profile}
	<StatusButton {profile} {onFavorite} onTap={toggle} busy={submitting} />
{:else}
	<Button
		size="icon-lg"
		onclick={toggle}
		variant="secondary"
		aria-checked={isFavorite}
		role="switch"
		aria-label={isFavorite
			? t("profile.topNav.favorite.a11y.remove")
			: t("profile.topNav.favorite.a11y.add")}
		class="size-12"
		disabled={submitting}
	>
		<StarIcon weight={isFavorite ? "fill" : "bold"} class="size-6" />
	</Button>
{/if}
