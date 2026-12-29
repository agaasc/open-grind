<script lang="ts">
	import ArrowLeftIcon from "phosphor-svelte/lib/ArrowLeftIcon";
	import MagnifyingGlassIcon from "phosphor-svelte/lib/MagnifyingGlassIcon";
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { onMount } from "svelte";

	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import { getConversations } from "#lib/chat/conversations-context.svelte.ts";
	import { escapeMeansBack } from "#lib/components/navigation/escape-back.ts";
	import ProfileItem from "#lib/components/profile/ProfileItem.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import RelativeTimeDynamic from "#lib/components/shared/RelativeTimeDynamic.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as Empty from "#lib/components/ui/empty/index.ts";
	import * as InputGroup from "#lib/components/ui/input-group/index.ts";
	import * as Item from "#lib/components/ui/item/index.ts";
	import * as Tabs from "#lib/components/ui/tabs/index.ts";
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { ownNameOf } from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { oldChatLink, oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import { currentPlatform } from "#lib/platform/os.ts";
	import {
		findChats,
		findChatsIn,
		findMessages,
		findPeople,
	} from "#lib/search/find.ts";
	import { searchNeedle } from "#lib/search/match.ts";
	import { messageJump } from "#lib/search/message-jump.svelte.ts";
	import {
		type SearchTab,
		searchState,
		searchTabs,
	} from "#lib/search/search-state.svelte.ts";
	import { returnTo } from "#lib/util/history.ts";
	import { observeIntersection } from "#lib/util/observe-intersection.ts";
	import { formatDistance } from "#lib/util/units.ts";
	import type { MessageHit } from "#lib/search/find.ts";
	import CacheNotice from "./CacheNotice.svelte";
	import MatchedText from "./MatchedText.svelte";
	import PeriodPicker from "./PeriodPicker.svelte";
	import ProfileSearchTools from "./ProfileSearchTools.svelte";
	import {
		called,
		searchedChats,
		searchedPeople,
	} from "./search-sources.svelte";

	let {
		covered = false,
		ourProfileId,
	}: { covered?: boolean; ourProfileId: number } = $props();

	const TYPING_PAUSE_MS = 200;
	const MESSAGES_SHOWN = 200;
	const ROWS_SHOWN = 100;

	const conversations = getConversations();

	let input: HTMLInputElement | null = $state(null);
	let scroller: HTMLElement | null = $state(null);
	let needle = $state(searchNeedle(searchState.query));

	$effect(() => {
		const next = searchNeedle(searchState.query);
		const timer = setTimeout(() => (needle = next), TYPING_PAUSE_MS);
		return () => clearTimeout(timer);
	});

	onMount(() => {
		if (currentPlatform() === "ios")
			oldChats.load().catch((error: unknown) => console.error(error));
		if (scroller) scroller.scrollTop = searchState.scrollTop;
		if (searchState.query === "" && !searchState.askDate)
			input?.focus({ preventScroll: true });
	});

	const period = $derived(searchState.period);
	const kept = $derived(
		[...(chatCache()?.chats ?? []), ...oldChats.besides(ourProfileId)].map(
			(chat) =>
				ownNameOf(chat.profileId) === null
					? chat
					: { ...chat, ...called(chat.profileId, chat.name) },
		),
	);
	const chats = $derived.by(() => {
		if (period !== null)
			return findChatsIn({ chats: kept, needle, period });
		if (needle === null) return [];
		return findChats({
			chats: searchedChats(conversations, ourProfileId),
			needle,
		});
	});
	/** More of them follow while scrolling. */
	let chatsShown = $state(ROWS_SHOWN);
	$effect(() => {
		void [needle, period];
		chatsShown = ROWS_SHOWN;
	});
	const messages = $derived(
		needle === null && period === null
			? { hits: [], total: 0 }
			: findMessages({
					chats: kept,
					needle,
					period,
					limit: MESSAGES_SHOWN,
				}),
	);
	const everyone = $derived(searchedPeople({ conversations, ourProfileId }));
	const people = $derived(
		needle === null ? [] : findPeople({ people: everyone, needle }),
	);
	const counts: Record<SearchTab, number> = $derived({
		chats: chats.length,
		messages: messages.total,
		profiles: people.length,
	});
	const tab = $derived(searchState.tab);
	const asked = $derived(
		needle !== null || (tab !== "profiles" && period !== null),
	);

	function close() {
		const { origin } = searchState;
		searchState.hide();
		if (origin === "browse") returnTo("/");
	}

	dismissOnBackGesture({
		active: () => !covered,
		dismiss: close,
		layer: "screen",
	});

	function onEscape(event: KeyboardEvent) {
		if (event.key !== "Escape" || covered || !escapeMeansBack(event))
			return;
		event.preventDefault();
		close();
	}

	const linkTo = (
		{ id, account }: { id: string; account?: number },
		message?: string,
	) =>
		account === undefined
			? `/chat/${id}`
			: oldChatLink({ account, id, message });

	function openMessage({ chat, message, match }: MessageHit) {
		if (chat.account !== undefined) return;
		messageJump.to({
			conversationId: chat.id,
			messageId: message.id,
			text: match.hit,
		});
	}
</script>

{#snippet from(account: number | undefined)}
	{#if account !== undefined}
		<span class="text-xs text-primary">
			{t("added.oldChats.from", {
				name:
					oldChats.account(account)?.name ||
					t("added.oldChats.unnamed", { id: String(account) }),
			})}
		</span>
	{/if}
{/snippet}

<svelte:window onkeydown={onEscape} />

<div
	data-slot="search-panel"
	class="flex h-full w-full min-w-list-rail flex-col"
>
	<div class="flex shrink-0 flex-col gap-2.5 px-4 pt-4 pb-2.5">
		<div class="-ms-2 flex items-center gap-1">
			<Button
				variant="ghost"
				size="icon-lg"
				aria-label={t("shell.backLink.a11y.label")}
				onclick={close}
			>
				<ArrowLeftIcon class="size-5.5" />
			</Button>
			<InputGroup.Root class="h-11">
				<InputGroup.Addon>
					<MagnifyingGlassIcon weight="bold" />
				</InputGroup.Addon>
				<InputGroup.Input
					bind:ref={input}
					bind:value={searchState.query}
					type="text"
					inputmode="search"
					enterkeyhint="search"
					autocomplete="off"
					autocapitalize="none"
					spellcheck={false}
					maxlength={100}
					aria-label={t("added.search.title")}
					placeholder={t("added.search.placeholder")}
					class="text-base"
					onkeydown={(event) => {
						if (event.key === "Enter") input?.blur();
					}}
				/>
				{#if searchState.query !== ""}
					<InputGroup.Addon align="inline-end">
						<Button
							variant="ghost"
							size="icon"
							aria-label={t("added.search.a11y.clear")}
							onclick={() => {
								searchState.query = "";
								input?.focus();
							}}
						>
							<XIcon weight="bold" />
						</Button>
					</InputGroup.Addon>
				{/if}
			</InputGroup.Root>
		</div>
		<Tabs.Root
			value={tab}
			onValueChange={(value) => {
				searchState.tab = value as SearchTab;
				if (scroller) scroller.scrollTop = 0;
			}}
		>
			<Tabs.List
				class="h-11! w-full"
				aria-label={t("added.search.a11y.tabs")}
			>
				{#each searchTabs as name (name)}
					<Tabs.Trigger value={name} class="gap-1.5 text-sm">
						{t(`added.search.tabs.${name}`)}
						{#if needle !== null || (name !== "profiles" && period !== null)}
							<span class="text-xs font-semibold">
								{formatInteger(counts[name])}
							</span>
						{/if}
					</Tabs.Trigger>
				{/each}
			</Tabs.List>
		</Tabs.Root>
		{#if tab !== "profiles"}
			<PeriodPicker bind:period={searchState.period} />
		{/if}
		{#if tab !== "profiles"}
			<CacheNotice />
		{/if}
	</div>
	<div
		bind:this={scroller}
		data-slot="search-results"
		role="region"
		aria-label={t("added.search.a11y.results")}
		class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-4 pb-[calc(var(--safe-area-bottom)+--spacing(6))]"
		onscroll={() => (searchState.scrollTop = scroller?.scrollTop ?? 0)}
	>
		{#if !asked}
			<p class="mx-6 my-16 text-center text-muted-foreground">
				{t(
					tab !== "profiles"
						? "added.search.tooShortOrDate"
						: "added.search.tooShort",
				)}
			</p>
		{:else if counts[tab] === 0}
			<Empty.Root class="flex-none">
				<Empty.Header>
					<Empty.Title>{t("added.search.none.title")}</Empty.Title>
					<Empty.Description>
						{t("added.search.none.description")}
					</Empty.Description>
				</Empty.Header>
			</Empty.Root>
		{:else if tab === "chats"}
			{#each chats.slice(0, chatsShown) as chat (`${chat.account} ${chat.id}`)}
				<ProfileItem
					avatar={{
						mediaHash: chat.photo,
						profileId: chat.profileId,
						saved: chat.saved,
					}}
					title={{
						value: chat.name,
						also: chat.also,
						match: chat.nameMatch,
					}}
					link={linkTo(chat)}
				>
					{#snippet description()}
						{#if chat.preview === null && period !== null}
							<Item.Description class="italic">
								{t("added.search.date.noText")}
							</Item.Description>
						{:else if chat.preview !== null}
							<Item.Description class="wrap-anywhere">
								<MatchedText
									text={chat.preview}
									match={chat.previewMatch}
								/>
							</Item.Description>
						{/if}
						{@render from(chat.account)}
					{/snippet}
					{#snippet actions()}
						<Item.Actions
							class="shrink-0 font-medium text-muted-foreground"
						>
							<RelativeTimeDynamic date={chat.at} />
						</Item.Actions>
					{/snippet}
				</ProfileItem>
			{/each}
			{#if chats.length > chatsShown}
				{#key chatsShown}
					<div
						class="h-1 shrink-0"
						use:observeIntersection={{
							handle: () => (chatsShown += ROWS_SHOWN),
							rootMargin: "600px",
						}}
					></div>
				{/key}
			{/if}
		{:else if tab === "messages"}
			{#each messages.hits as hit (`${hit.chat.account} ${hit.chat.id} ${hit.message.id}`)}
				<a
					href={linkTo(hit.chat, hit.message.id)}
					data-slot="message-hit"
					onclick={() => openMessage(hit)}
					class="flex shrink-0 items-start gap-3 rounded-lg border-b px-1 pt-3 pb-3.5"
				>
					<UserAvatar
						mediaHash={hit.chat.photo}
						profileId={hit.chat.profileId}
						saved={hit.chat.saved}
						class="size-11 shrink-0 rounded-lg bg-neutral-700 *:rounded-lg"
					/>
					<span class="flex min-w-0 flex-1 flex-col gap-0.5">
						<span class="flex justify-between gap-2">
							<span
								class="truncate text-[0.9375rem] font-medium"
								translate="no"
							>
								{hit.chat.name || t("common.someone")}
							</span>
							<span
								class="shrink-0 text-xs text-muted-foreground"
							>
								<RelativeTimeDynamic date={hit.message.at} />
							</span>
						</span>
						<span
							class="line-clamp-2 text-[0.9375rem] wrap-anywhere text-foreground/85"
						>
							{#if hit.message.mine}
								<span class="text-muted-foreground">
									{t("added.search.you")}
								</span>
							{/if}
							{#if hit.message.text === null}
								<span class="text-muted-foreground italic">
									{t("added.search.date.noText")}
								</span>
							{:else}
								<MatchedText text="" match={hit.match} />
							{/if}
						</span>
						{@render from(hit.chat.account)}
					</span>
				</a>
			{/each}
			{#if messages.total > messages.hits.length}
				<p class="py-4 text-center text-sm text-muted-foreground">
					{t("added.search.mostShown", {
						shown: formatInteger(messages.hits.length),
						total: formatInteger(messages.total),
					})}
				</p>
			{/if}
		{:else}
			{#each people.slice(0, ROWS_SHOWN) as person (person.id)}
				<ProfileItem
					avatar={{
						mediaHash: person.photo,
						profileId: person.id,
					}}
					title={{
						value: person.name,
						also: person.also,
						match: person.nameMatch,
					}}
					link="/profile/{person.id}"
				>
					{#snippet description()}
						{#if person.age !== null || person.aboutMatch}
							<Item.Description class="wrap-anywhere">
								{#if person.aboutMatch}
									<MatchedText
										text=""
										match={person.aboutMatch}
									/>
								{:else if person.age !== null}
									{formatInteger(person.age)}
								{/if}
							</Item.Description>
						{/if}
					{/snippet}
					{#snippet actions()}
						{#if person.distance !== null}
							<Item.Actions
								class="shrink-0 font-medium text-muted-foreground"
							>
								{formatDistance(
									person.distance,
									preferencesSnapshot().units,
								)}
							</Item.Actions>
						{/if}
					{/snippet}
				</ProfileItem>
			{/each}
		{/if}
		{#if tab === "profiles"}
			<ProfileSearchTools people={everyone} />
		{/if}
	</div>
</div>
