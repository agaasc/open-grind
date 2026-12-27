<script lang="ts">
	import ChecksIcon from "phosphor-svelte/lib/ChecksIcon";
	import ImageIcon from "phosphor-svelte/lib/ImageIcon";
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";
	import VideoCameraIcon from "phosphor-svelte/lib/VideoCameraIcon";
	import { SvelteSet } from "svelte/reactivity";

	import DisplayName from "#lib/components/profile/DisplayName.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Checkbox } from "#lib/components/ui/checkbox/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { nameFor } from "#lib/details/details.svelte.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		type ChatToSave,
		KINDS,
		type SaveKind,
	} from "#lib/vault/chat-saver.svelte.ts";
	import {
		chatSaver,
		saveFromChats,
	} from "#lib/vault/save-from-chats.svelte.ts";

	let {
		open = $bindable(),
		chats,
		one = false,
	}: {
		open: boolean;
		chats: readonly ChatToSave[];
		/** From the chat with one person, so there is nothing to choose. */
		one?: boolean;
	} = $props();

	const icons = {
		photos: ImageIcon,
		videos: VideoCameraIcon,
		albums: ImagesIcon,
	};
	const kinds = new SvelteSet<SaveKind>(KINDS);
	const all = $derived(kinds.size === KINDS.length);
	/** Those left out, so a new chat is in by itself. */
	const without = new SvelteSet<string>();
	let choosing = $state(false);

	const chosen = $derived(
		chats.filter(({ conversationId }) => !without.has(conversationId)),
	);

	const hasOld = $derived(chosen.some(({ old }) => old !== undefined));

	const numbers = $derived({
		chosen: formatInteger(chosen.length),
		total: formatInteger(chats.length),
	});

	const setAll = (on: boolean) => {
		for (const kind of KINDS)
			if (on) kinds.add(kind);
			else kinds.delete(kind);
	};

	const selectAll = (on: boolean) => {
		without.clear();
		if (!on)
			for (const { conversationId } of chats) without.add(conversationId);
	};

	function start() {
		// Closing can take the chats away, so what was chosen is kept first.
		const job = { chats: [...chosen], kinds: new Set(kinds) };
		open = false;
		void saveFromChats(job);
	}
</script>

<ResponsiveDialog.Root
	bind:open={
		() => open,
		(next) => {
			open = next;
			choosing = false;
		}
	}
>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{choosing
						? t("added.vault.fromChats.choose")
						: one && chats[0]?.name
							? t("added.vault.fromChats.titleOf", {
									name: chats[0].name,
								})
							: t(
									one
										? "added.vault.fromChats.titleOne"
										: "added.vault.fromChats.title",
								)}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex flex-col gap-4 pb-4"
				drawerClass="px-4"
				data-slot="save-from-chats"
			>
				{#if choosing}
					<div class="flex items-center justify-between gap-3">
						<span class="text-sm text-muted-foreground">
							{t("added.vault.fromChats.chosen", numbers)}
						</span>
						<Button
							variant="ghost"
							onclick={() => selectAll(without.size > 0)}
						>
							{t(
								without.size > 0
									? "added.vault.fromChats.selectAll"
									: "added.vault.fromChats.selectNone",
							)}
						</Button>
					</div>
					<ul class="flex flex-col">
						{#each chats as chat (chat.conversationId)}
							<li
								class="border-b [contain-intrinsic-height:4rem] [content-visibility:auto]"
							>
								<label
									class="flex min-h-16 items-center gap-3 py-2"
								>
									<UserAvatar
										mediaHash={chat.photo}
										profileId={chat.profileId}
										saved={chat.old?.face}
										class="size-12 shrink-0 overflow-hidden rounded-xl"
									/>
									<span class="flex min-w-0 flex-1 flex-col">
										<span class="truncate font-semibold">
											<DisplayName
												name={nameFor(
													chat.profileId,
													chat.name,
												)}
											/>
										</span>
										<span
											class="text-sm text-muted-foreground"
										>
											{formatDate({
												date: chat.lastActivity,
												preset: "monthDayYear",
											})}{chat.old?.account
												? ` · ${chat.old.account}`
												: ""}
										</span>
									</span>
									<Checkbox
										class="size-7 rounded-full [&_svg]:size-5"
										bind:checked={
											() =>
												!without.has(
													chat.conversationId,
												),
											(on) =>
												void (on
													? without.delete(
															chat.conversationId,
														)
													: without.add(
															chat.conversationId,
														))
										}
									/>
								</label>
							</li>
						{/each}
					</ul>
					<div class="sticky bottom-0 bg-popover pt-2 pb-1">
						<Button
							size="lg"
							class="w-full"
							disabled={chosen.length === 0}
							onclick={() => (choosing = false)}
						>
							{t("added.vault.fromChats.use", {
								count: chosen.length,
							})}
						</Button>
					</div>
				{:else}
					{#if !one}
						<button
							type="button"
							class="flex min-h-14 items-center gap-3 rounded-2xl bg-secondary px-4 text-start"
							disabled={chats.length === 0}
							onclick={() => (choosing = true)}
						>
							<span class="flex-1 font-semibold">
								{chats.length === 0
									? t("added.vault.fromChats.noChats")
									: without.size === 0
										? t("added.vault.fromChats.allChats", {
												count: chats.length,
											})
										: t(
												"added.vault.fromChats.someChats",
												numbers,
											)}
							</span>
							{#if chats.length > 0}
								<span
									class="text-sm font-semibold text-primary"
								>
									{t("added.vault.fromChats.change")}
								</span>
							{/if}
						</button>
					{/if}
					<div class="flex flex-col">
						{#each KINDS as kind (kind)}
							{@const Icon = icons[kind]}
							<label
								class="flex min-h-15 items-center gap-3.5 border-b text-base"
							>
								<Icon
									weight="bold"
									class="size-6 text-primary"
								/>
								<span class="flex-1 font-medium">
									{t(`added.vault.fromChats.kind.${kind}`)}
								</span>
								<Checkbox
									class="size-7 rounded-lg [&_svg]:size-5"
									bind:checked={
										() => kinds.has(kind),
										(on) =>
											void (on
												? kinds.add(kind)
												: kinds.delete(kind))
									}
								/>
							</label>
						{/each}
						<label
							class="flex min-h-15 items-center gap-3.5 text-base"
						>
							<ChecksIcon
								weight="bold"
								class="size-6 text-primary"
							/>
							<span class="flex-1 font-semibold">
								{t("added.vault.fromChats.kind.all")}
							</span>
							<Checkbox
								class="size-7 rounded-lg [&_svg]:size-5"
								bind:checked={() => all, setAll}
							/>
						</label>
					</div>
					<p class="text-sm text-muted-foreground">
						{t("added.vault.fromChats.note")}
						{#if hasOld}{t("added.vault.fromChats.noteOld")}{/if}
					</p>
					<Button
						size="lg"
						disabled={kinds.size === 0 ||
							chosen.length === 0 ||
							chatSaver.running}
						onclick={start}
					>
						{t("added.vault.save.action")}
					</Button>
				{/if}
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
