<script lang="ts">
	import CopyIcon from "phosphor-svelte/lib/CopyIcon";
	import { onMount, tick, untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import {
		type CachedChat,
		type CachedMessage,
		profileOf,
	} from "#lib/chat-cache/model.ts";
	import { signedInProfileIdSnapshot } from "#lib/api/current-session.ts";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import VaultTile from "#lib/components/vault/VaultTile.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { formatClockTime, formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		type OldAccount,
		oldFaceUrl,
		oldMediaUrl,
	} from "#lib/old-chats/old-chats.svelte.ts";
	import { openLightbox } from "#lib/util/photoswipe/index.ts";

	import SavedProfile from "./SavedProfile.svelte";

	let {
		account,
		chat,
		message,
	}: {
		account: OldAccount;
		chat: CachedChat;
		message: string | null;
	} = $props();

	const PAGE = 150;
	const sought = untrack(() =>
		chat.messages.findIndex(({ id }) => id === message),
	);
	let count = $state(Math.max(PAGE, sought + PAGE / 2));
	let list = $state<HTMLElement | null>(null);
	let end = $state<HTMLElement | null>(null);
	let shown = $state<number | null>(null);

	const src = (id: string) => oldMediaUrl({ account: account.id, id });
	const face = $derived(oldFaceUrl({ account: account.id, ...chat }));
	const profile = $derived(profileOf(chat));
	let showingProfile = $state(false);
	const dayOf = (at: number) =>
		formatDate({ date: at, preset: "dayMonthYear" });

	/** Oldest first, as in a chat. */
	const messages = $derived(chat.messages.slice(0, count).toReversed());
	const viewable = $derived(
		messages.flatMap(({ id, media }) =>
			media && media.type !== "audio" ? [{ id, ...media }] : [],
		),
	);

	function goToStart() {
		const target =
			message === null
				? null
				: list?.querySelector(
						`[data-message="${CSS.escape(message)}"]`,
					);
		if (target) target.scrollIntoView({ block: "center" });
		else end?.scrollIntoView({ block: "end" });
	}

	// A new page is first put at its top, so this has to come after it.
	onMount(() => {
		let frame = requestAnimationFrame(() => {
			frame = requestAnimationFrame(goToStart);
		});
		return () => cancelAnimationFrame(frame);
	});

	async function showOlder() {
		const first = list?.querySelector("[data-message]");
		count += PAGE;
		await tick();
		first?.scrollIntoView({ block: "start" });
	}

	async function copyId(profileId: number) {
		try {
			const clipboard =
				await import("@tauri-apps/plugin-clipboard-manager");
			const id = String(profileId);
			await clipboard.writeText(id);
			toast.success(t("profile.topNav.actionsMenu.idCopied", { id }));
		} catch (error) {
			console.error(error);
			toast.error(t("profile.topNav.actionsMenu.errors.copyIdFailed"));
		}
	}

	function open({ id }: CachedMessage) {
		shown = viewable.findIndex((one) => one.id === id);
	}

	$effect(() => {
		if (shown === null) return;
		const held = viewable;
		const controller = new AbortController();
		openLightbox({
			items: held.map(({ id, width, height }) => ({
				src: src(id),
				...(width && height ? { width, height } : {}),
			})),
			index: shown,
			videoAt: (index) => {
				const item = held[index];
				return item?.type === "video"
					? { src: src(item.id), poster: null }
					: null;
			},
			signal: controller.signal,
			onClosed: () => (shown = null),
		}).catch((error: unknown) => {
			if (controller.signal.aborted) return;
			console.error(error);
			shown = null;
		});
		return () => controller.abort();
	});
</script>

<div class="flex flex-col gap-4 rounded-2xl border p-4">
	<div class="flex items-center gap-3">
		<UserAvatar
			mediaHash={chat.photo}
			profileId={chat.profileId}
			saved={face}
			class="size-14 shrink-0 overflow-hidden rounded-full"
		/>
		<div class="flex min-w-0 flex-1 flex-col gap-0.5">
			<h2 class="truncate text-lg font-semibold" translate="no">
				{chat.name || t("common.someone")}
			</h2>
			<p class="text-sm text-muted-foreground">
				{account.id === signedInProfileIdSnapshot()
					? t("added.blockedChats.readOnly")
					: t("added.oldChats.readOnly", {
							name:
								account.name ||
								t("added.oldChats.unnamed", {
									id: String(account.id),
								}),
						})}
			</p>
		</div>
	</div>
	{#if chat.profileId !== null}
		{@const { profileId } = chat}
		<div class="flex gap-2">
			{#if profile !== null}
				<Button class="flex-1" onclick={() => (showingProfile = true)}>
					{t("added.oldChats.profile")}
				</Button>
			{/if}
			<Button
				variant="secondary"
				class="flex-1"
				href="/profile/{profileId}"
			>
				{t("added.oldChats.openProfile")}
			</Button>
			<Button
				variant="secondary"
				size="icon"
				aria-label={t("profile.topNav.actionsMenu.copyId")}
				onclick={() => void copyId(profileId)}
			>
				<CopyIcon weight="bold" />
			</Button>
		</div>
	{/if}
</div>

{#if profile !== null && chat.info}
	<SavedProfile
		bind:open={showingProfile}
		{profile}
		photo={face}
		at={chat.info.at}
		ourProfileId={account.id}
	/>
{/if}

<div bind:this={list} class="flex flex-col gap-1.5" data-slot="old-chat">
	{#if count < chat.messages.length}
		<Button variant="ghost" onclick={showOlder}>
			{t("added.oldChats.older")}
		</Button>
	{/if}
	{#each messages as one, index (one.id)}
		{@const day = dayOf(one.at)}
		{#if index === 0 || dayOf(messages[index - 1]!.at) !== day}
			<p
				class="pt-4 pb-1 text-center text-xs font-medium text-muted-foreground"
			>
				{day}
			</p>
		{/if}
		<div
			data-message={one.id}
			class={[
				"flex max-w-4/5 flex-col gap-0.5",
				one.mine ? "items-end self-end" : "items-start self-start",
			]}
		>
			{#if one.media?.type === "audio"}
				<audio src={src(one.id)} controls preload="none"></audio>
			{:else if one.media}
				<div class="w-48">
					<VaultTile
						elsewhere
						src={src(one.id)}
						video={one.media.type === "video"}
						label={t(
							one.media.type === "video"
								? "added.oldChats.video"
								: "added.oldChats.photo",
						)}
						onclick={() => open(one)}
					/>
				</div>
			{:else}
				<p
					class={[
						"rounded-2xl px-3.5 py-2 text-[0.9375rem] wrap-anywhere whitespace-pre-wrap",
						one.mine
							? "bg-primary text-primary-foreground"
							: "bg-muted",
						one.text === null && "italic opacity-70",
						one.id === message && "ring-2 ring-ring",
					]}
				>
					{one.text ??
						t(
							one.unsent
								? "added.oldChats.unsent"
								: "added.oldChats.noText",
						)}
				</p>
			{/if}
			<span class="px-1 text-xs text-muted-foreground">
				{formatClockTime(one.at)}
			</span>
		</div>
	{/each}
	<div bind:this={end} class="scroll-mb-32"></div>
</div>
