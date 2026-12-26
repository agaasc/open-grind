<script lang="ts">
	import { toast } from "svelte-sonner";

	import TastesSection from "#lib/components/private-history/TastesSection.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { profileOfPerson } from "./status-profile";

	let { profile }: { profile: Profile } = $props();

	const person = $derived(privateHistory.person(profile.profileId));
</script>

{#key profile.profileId}
	<TastesSection
		name={person?.name || (profile.displayName ?? "")}
		tastes={person?.tastes ?? {}}
		onChange={(tastes) =>
			void privateHistory
				.setTastes({ profile: profileOfPerson(profile), tastes })
				.catch((error: unknown) => {
					console.error(error);
					toast.error(t("added.private.errors.saveFailed"));
				})}
	/>
{/key}
