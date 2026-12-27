<script lang="ts">
	import ProfileMiniCard from "#lib/components/profile/ProfileMiniCard.svelte";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { ViewerProfile } from "#lib/model/interest/views.ts";

	let {
		view,
		...attributes
	}: {
		view: ViewerProfile;
	} & import("svelte/elements").HTMLAttributes<HTMLDivElement> = $props();
</script>

<div {...attributes}>
	<ProfileMiniCard
		mediaHash={view.profileImageMediaHash}
		profileId={view.profileId}
		displayName={nameFor(view.profileId, view.displayName)}
		distance={view.distance}
		onlineUntil={view.onlineUntil}
		isFavorite={view.isFavorite}
		status={privateHistory.gridMarkOf(view.profileId)}
		href="/profile/{view.profileId}"
		class="focus-ring-overlay rounded-[inherit]"
	/>
</div>
