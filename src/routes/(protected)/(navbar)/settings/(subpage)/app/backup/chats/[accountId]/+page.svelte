<script lang="ts">
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { describeArchiveError } from "#lib/archive/describe.ts";
	import ProfileItem from "#lib/components/profile/ProfileItem.svelte";
	import RelativeTimeDynamic from "#lib/components/shared/RelativeTimeDynamic.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as Item from "#lib/components/ui/item/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		newestIn,
		oldChatLink,
		oldFaceUrl,
		oldChats,
	} from "#lib/old-chats/old-chats.svelte.ts";
	import { fold } from "#lib/search/match.ts";

	const { params }: import("./$types").PageProps = $props();

	const PAGE = 100;
	let query = $state("");
	let shown = $state(PAGE);

	const account = $derived(oldChats.account(Number(params.accountId)));
	const found = $derived(
		account?.chats.filter(({ name }) =>
			fold(name).includes(fold(query.trim())),
		) ?? [],
	);

	onMount(() => {
		oldChats.load().catch((error: unknown) => {
			console.error(error);
			toast.error(describeArchiveError(error));
		});
	});
</script>

{#if account}
	<p class="px-1 text-sm text-muted-foreground">
		{t("added.oldChats.from", {
			name:
				account.name ||
				t("added.oldChats.unnamed", { id: String(account.id) }),
		})}
	</p>
	<Input
		type="search"
		bind:value={query}
		placeholder={t("added.oldChats.search")}
		aria-label={t("added.oldChats.search")}
		autocomplete="off"
	/>
	<div class="flex flex-col" data-slot="old-chats">
		{#each found.slice(0, shown) as chat (chat.id)}
			<ProfileItem
				avatar={{
					mediaHash: chat.photo,
					profileId: chat.profileId,
					saved: oldFaceUrl({ account: account.id, ...chat }),
				}}
				title={{ value: chat.name, match: null }}
				link={oldChatLink({ account: account.id, id: chat.id })}
			>
				{#snippet description()}
					<Item.Description class="line-clamp-1 wrap-anywhere">
						{chat.messages[0]?.text ??
							t("added.search.date.noText")}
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
		{:else}
			<p class="py-10 text-center text-muted-foreground">
				{t("added.oldChats.none")}
			</p>
		{/each}
	</div>
	{#if found.length > shown}
		<Button variant="secondary" onclick={() => (shown += PAGE)}>
			{t("added.oldChats.more")}
		</Button>
	{/if}
{/if}
