<script lang="ts">
	import StatusIcon from "#lib/components/private-history/StatusIcon.svelte";
	import DistanceFormatted from "#lib/components/profile/DistanceFormatted.svelte";
	import FavoriteStar from "#lib/components/profile/FavoriteStar.svelte";
	import ProfileItem from "#lib/components/profile/ProfileItem.svelte";
	import TapIcon from "#lib/components/profile/TapIcon.svelte";
	import RelativeTimeDynamic from "#lib/components/shared/RelativeTimeDynamic.svelte";
	import * as Item from "#lib/components/ui/item/index.ts";
	import { nameBehind, nameFor } from "#lib/details/details.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { TapProfile } from "#lib/model/interest/tap-profile.ts";

	let { tap }: { tap: TapProfile } = $props();

	const status = $derived(privateHistory.gridMarkOf(tap.profileId));
</script>

{#snippet favorite()}
	{#if status !== null}
		<StatusIcon {status} />
	{:else}
		<FavoriteStar />
	{/if}
{/snippet}

<ProfileItem
	avatar={{
		mediaHash: tap.profileImageMediaHash,
		profileId: tap.profileId,
	}}
	title={{
		value: nameFor(tap.profileId, tap.displayName),
		also: nameBehind(tap.profileId, tap.displayName),
		badge: tap.isFavorite || status !== null ? favorite : undefined,
	}}
	onlineUntil={tap.onlineUntil}
	link="/profile/{tap.profileId}"
>
	{#snippet description()}
		{#if tap.distance !== null}
			<Item.Description class="text-muted-foreground">
				<DistanceFormatted distance={tap.distance} />
			</Item.Description>
		{/if}
	{/snippet}
	{#snippet actions()}
		<Item.Actions
			class="flex min-w-6 flex-col items-end gap-1 @max-row:hidden"
		>
			<span
				class="max-w-full truncate text-right font-medium text-muted-foreground"
			>
				<RelativeTimeDynamic date={tap.timestamp} />
			</span>
			{#if tap.tapType !== null}
				<TapIcon tapType={tap.tapType} />
			{/if}
		</Item.Actions>
	{/snippet}
</ProfileItem>
