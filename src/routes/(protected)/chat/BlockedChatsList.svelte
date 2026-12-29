<script lang="ts">
	import { blockedChats } from "#lib/blocked-chats/blocked-chats.svelte.ts";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import ProfileItem from "#lib/components/profile/ProfileItem.svelte";
	import RelativeTimeDynamic from "#lib/components/shared/RelativeTimeDynamic.svelte";
	import * as Item from "#lib/components/ui/item/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { nameBehind, nameFor } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { newestIn, oldFaceUrl } from "#lib/old-chats/old-chats.svelte.ts";
	import { observeIntersection } from "#lib/util/observe-intersection.ts";

	let { by, ourProfileId }: { by: "us" | "them"; ourProfileId: number } =
		$props();

	const PAGE = 60;
	let most = $state(PAGE);
	const chats = $derived(blockedChats.list(by, ourProfileId));
</script>

<div class="flex flex-col gap-1" data-slot="blocked-chats">
	<p class="px-1 pb-2 text-sm text-muted-foreground">
		{t("added.blockedChats.note")}
	</p>
	{#each chats.slice(0, most) as chat (chat.id)}
		<ProfileItem
			avatar={{
				mediaHash: chat.photo,
				profileId: chat.profileId,
				saved: oldFaceUrl({ account: ourProfileId, ...chat }),
			}}
			title={{
				value: nameFor(chat.profileId, chat.name),
				also: nameBehind(chat.profileId, chat.name),
			}}
			link={`/chat/${chat.id}`}
		>
			{#snippet description()}
				<Item.Description class="line-clamp-2 wrap-anywhere">
					{chat.messages[0]?.text ?? t("added.search.date.noText")}
				</Item.Description>
			{/snippet}
			{#snippet actions()}
				<Item.Actions
					class="shrink-0 font-medium text-muted-foreground"
				>
					<RelativeTimeDynamic date={newestIn(chat)} />
				</Item.Actions>
			{/snippet}
		</ProfileItem>
	{/each}
	{#if chats.length > most}
		{#key most}
			<div
				class="h-1"
				use:observeIntersection={{
					handle: () => (most += PAGE),
					rootMargin: "600px",
				}}
			></div>
		{/key}
	{/if}
	{#if blockedChats.checking}
		<div class="flex flex-col items-center gap-2 py-6" role="status">
			<Spinner class="size-7" />
			<p class="text-sm text-muted-foreground">
				{t("added.blockedChats.checking")}
			</p>
		</div>
	{:else if blockedChats.error}
		<ApiErrorDisplay
			error={blockedChats.error}
			onRetry={() => void blockedChats.check(ourProfileId)}
		/>
	{:else if chats.length === 0}
		<p class="py-8 text-center text-muted-foreground" role="status">
			{t(
				by === "us"
					? "added.blockedChats.noneUs"
					: "added.blockedChats.noneThem",
			)}
		</p>
	{/if}
</div>
