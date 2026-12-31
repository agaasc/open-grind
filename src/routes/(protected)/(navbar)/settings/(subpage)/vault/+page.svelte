<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import SlidersHorizontalIcon from "phosphor-svelte/lib/SlidersHorizontalIcon";
	import StackPlusIcon from "phosphor-svelte/lib/StackPlusIcon";
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";

	import { signedInProfileIdSnapshot } from "#lib/api/current-session.ts";
	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import { setSubpageActions } from "#lib/components/shared/subpage-actions-context.svelte.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import ImportAllProgress from "#lib/components/vault/ImportAllProgress.svelte";
	import ImportAllQuestion from "#lib/components/vault/ImportAllQuestion.svelte";
	import SaveFromChats from "#lib/components/vault/SaveFromChats.svelte";
	import SavingFromChats from "#lib/components/vault/SavingFromChats.svelte";
	import ShowPhotos from "#lib/components/vault/ShowPhotos.svelte";
	import VaultGate from "#lib/components/vault/VaultGate.svelte";
	import VaultProgressBar from "#lib/components/vault/VaultProgressBar.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { firstFrameSrc } from "#lib/util/media.ts";
	import { chatsToSave } from "#lib/vault/chat-saver.svelte.ts";
	import { vaultGroupName } from "#lib/vault/describe.ts";
	import {
		type FilledGroup,
		sizeOf,
		type VaultItem,
	} from "#lib/vault/model.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import {
		chatSaver,
		countAll,
		importAll,
		savableOldChats,
	} from "#lib/vault/save-from-chats.svelte.ts";
	import { lookClass } from "#lib/vault/look.svelte.ts";
	import { vaultMediaUrl } from "#lib/vault/store.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";

	setSubpageActions(actions);

	let shown = $state<"all" | "mine" | "received">("all");

	let fromChats = $state(false);
	const chats = $derived(
		fromChats
			? [...chatsToSave(chatCache()?.chats ?? []), ...savableOldChats()]
			: [],
	);
	$effect(() => {
		if (fromChats)
			oldChats.load().catch((error: unknown) => console.error(error));
	});

	const sections = $derived(
		(["mine", "received"] as const)
			.filter((source) => shown === "all" || shown === source)
			.map((source) => ({
				source,
				groups: vault.groups.filter((group) => group.source === source),
			}))
			.filter(({ groups }) => groups.length > 0),
	);
	const itemCount = (count: number) => t("added.vault.items", { count });

	function about(group: FilledGroup): string {
		const items = itemCount(group.items.length);
		return group.source === "received" && group.title
			? t("added.vault.about", { title: group.title, items })
			: items;
	}
</script>

{#snippet actions()}
	<Button
		variant="ghost"
		size="icon-lg"
		class="size-12"
		href="/settings/vault/settings"
		aria-label={t("added.vault.settings")}
	>
		<SlidersHorizontalIcon class="size-6" />
	</Button>
{/snippet}

{#snippet picture(item: VaultItem | undefined, className: string)}
	{#if item === undefined}
		<span class={["bg-muted", className]}></span>
	{:else if item.type === "video"}
		<span class={["overflow-hidden bg-muted", className]}>
			<!-- svelte-ignore a11y_media_has_caption -->
			<video
				src={firstFrameSrc(vaultMediaUrl({ id: item.id }))}
				preload="metadata"
				muted
				playsinline
				class={[
					"pointer-events-none size-full object-cover",
					lookClass(),
				]}
			></video>
		</span>
	{:else}
		<span class={["overflow-hidden bg-muted", className]}>
			<img
				src={vaultMediaUrl({ id: item.id, small: true })}
				alt=""
				loading="lazy"
				draggable="false"
				class={["size-full object-cover", lookClass()]}
			/>
		</span>
	{/if}
{/snippet}

<VaultGate>
	<div
		role="group"
		aria-label={t("added.vault.filter")}
		class="grid grid-cols-3 gap-1 rounded-full border p-1"
	>
		{#each ["all", "mine", "received"] as const as source (source)}
			<Button
				variant={shown === source ? "default" : "ghost"}
				class="rounded-full"
				aria-pressed={shown === source}
				onclick={() => (shown = source)}
			>
				{t(`added.vault.${source}`)}
			</Button>
		{/each}
	</div>
	{#if sections.length > 0}
		<ShowPhotos class="justify-between px-1" />
	{/if}
	{#if chatSaver.running}
		<SavingFromChats />
	{:else if importAll.working}
		<ImportAllProgress />
	{:else if extra("saveFromChats")}
		<button
			type="button"
			class="flex min-h-19 items-center gap-3.5 rounded-2xl border px-4 py-2.5 text-start"
			onclick={() => (fromChats = true)}
		>
			<VaultIcon weight="bold" class="size-6.5 shrink-0 text-primary" />
			<span class="flex min-w-0 flex-1 flex-col">
				<span class="font-semibold">
					{t("added.vault.fromChats.title")}
				</span>
				<span class="text-sm text-muted-foreground">
					{t("added.vault.fromChats.about")}
				</span>
			</span>
			<CaretRightIcon class="size-4.5 shrink-0 text-muted-foreground" />
		</button>
		<button
			type="button"
			class="flex min-h-19 items-center gap-3.5 rounded-2xl border px-4 py-2.5 text-start"
			onclick={() => {
				const account = signedInProfileIdSnapshot();
				if (account !== null) void countAll(account);
			}}
		>
			<StackPlusIcon
				weight="bold"
				class="size-6.5 shrink-0 text-primary"
			/>
			<span class="flex min-w-0 flex-1 flex-col">
				<span class="font-semibold">
					{t("added.vault.importAll.title")}
				</span>
				<span class="text-sm text-muted-foreground">
					{t("added.vault.importAll.about")}
				</span>
			</span>
			<CaretRightIcon class="size-4.5 shrink-0 text-muted-foreground" />
		</button>
	{/if}
	{#if !importAll.working}
		<VaultProgressBar />
	{/if}
	{#each sections as { source, groups } (source)}
		<section class="flex flex-col gap-3" data-slot="vault-section">
			<h2 class="px-1 text-sm font-medium text-muted-foreground">
				{t(`added.vault.${source}`)}
			</h2>
			<ul class="grid grid-cols-2 gap-x-3.5 gap-y-4.5 sm:grid-cols-3">
				{#each groups as group (group.id)}
					<li>
						<a
							href="/settings/vault/{group.id}"
							class="flex flex-col gap-2"
						>
							<span
								class="grid aspect-3/2 grid-cols-[2fr_1fr] grid-rows-2 gap-1 overflow-hidden"
							>
								{@render picture(
									group.items[0],
									"row-span-2 rounded-xl min-h-0",
								)}
								{@render picture(
									group.items[1],
									"rounded-lg min-h-0",
								)}
								{@render picture(
									group.items[2],
									"rounded-lg min-h-0",
								)}
							</span>
							<span class="flex min-w-0 flex-col px-1">
								<span class="truncate font-medium">
									{vaultGroupName(group)}
								</span>
								<span
									class="truncate text-sm text-muted-foreground"
								>
									{about(group)}
								</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
	{#if sections.length === 0}
		<div class="flex flex-col gap-2 py-10 text-center">
			<p class="font-medium">{t("added.vault.empty")}</p>
			<p class="text-sm text-muted-foreground">
				{t("added.vault.emptyNote")}
			</p>
		</div>
	{:else}
		<p class="px-1 text-sm text-muted-foreground">
			{t("added.vault.total", {
				items: itemCount(vault.items.length),
				size: describeCacheSize(sizeOf(vault.items)),
			})}
		</p>
	{/if}
</VaultGate>

<SaveFromChats {chats} bind:open={fromChats} />
<ImportAllQuestion />
