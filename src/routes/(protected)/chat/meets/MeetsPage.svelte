<script lang="ts">
	import GearIcon from "phosphor-svelte/lib/GearIcon";
	import MagnifyingGlassIcon from "phosphor-svelte/lib/MagnifyingGlassIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import SlidersHorizontalIcon from "phosphor-svelte/lib/SlidersHorizontalIcon";

	import RecoveryCodeDialog from "#lib/components/archive/RecoveryCodeDialog.svelte";
	import StayCard from "#lib/components/private-history/StayCard.svelte";
	import PlanEditor from "#lib/components/private-history/PlanEditor.svelte";
	import ProgressiveBlur from "#lib/components/shared/ProgressiveBlur.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		meetsLock,
		meetsParts,
		meetsTab,
	} from "#lib/meets/meets.svelte.ts";
	import { stays } from "#lib/meets/stay.svelte.ts";
	import { isRunning } from "#lib/meets/stays.ts";
	import { getNow } from "#lib/util/now.ts";
	import { isMyMeets } from "#lib/mymeets/here.ts";
	import { scrollsToTopOnStatusBarTap } from "#lib/platform/status-bar-tap.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { restoreScrollOnce } from "#lib/util/scroll-restore.svelte.ts";
	import { topChrome } from "#lib/util/screen-chrome.svelte.ts";
	import InboxTabs from "../InboxTabs.svelte";
	import LockedMeets from "./LockedMeets.svelte";
	import MetPart from "./MetPart.svelte";
	import NextPart from "./NextPart.svelte";
	import NoPart from "./NoPart.svelte";

	let { class: className }: { class?: import("svelte/elements").ClassValue } =
		$props();

	let planning = $state(false);
	let newCode = $state<string | null>(null);

	let container: HTMLDivElement | null = $state(null);
	restoreScrollOnce({
		container: () => container,
		state: {
			get loading() {
				return !meetsLock.open;
			},
			error: null,
			get scrollY() {
				return meetsTab.scrollY[meetsTab.part];
			},
		},
	});
</script>

{#snippet now()}
	{#each stays().filter( (stay) => isRunning(stay, getNow()), ) as stay (stay.id)}
		<StayCard {stay} />
	{/each}
{/snippet}

<div class="flex h-full w-full min-w-list-rail flex-col">
	<div class="relative flex min-h-0 flex-1 flex-col">
		{#if meetsLock.open}
			<ProgressiveBlur
				direction="topToBottom"
				data-fixed-header
				class="absolute inset-x-0 top-0 z-10"
				bgClass="bg-linear-to-b from-background to-transparent"
				{@attach topChrome}
			>
				<div class="flex min-h-10 items-center px-4 pt-4 pb-2">
					<div
						role="group"
						aria-label={t("added.meets.parts")}
						data-scroll-intent="x"
						class="scrollbar-thin flex min-w-0 flex-1 gap-1.5 overflow-x-auto"
					>
						{#each meetsParts as part (part)}
							<button
								type="button"
								aria-pressed={meetsTab.part === part}
								onclick={() => {
									meetsTab.part = part;
									container?.scrollTo({ top: 0 });
								}}
								class="min-h-10 rounded-full bg-secondary px-4 text-sm font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground"
							>
								{t(`added.meets.part.${part}`)}
							</button>
						{/each}
					</div>
					{#if isMyMeets}
						<Button
							variant="ghost"
							size="icon-lg"
							aria-label={t("added.private.people.search")}
							onclick={() => {
								meetsTab.part = "met";
								meetsTab.searching = true;
							}}
						>
							<MagnifyingGlassIcon
								weight="bold"
								class="size-5.5"
							/>
						</Button>
					{:else}
						<Button
							variant="ghost"
							size="icon-lg"
							href="/settings/into"
							aria-label={t("added.meets.into.title")}
						>
							<SlidersHorizontalIcon
								weight="bold"
								class="size-5.5"
							/>
						</Button>
						<Button
							variant="ghost"
							size="icon-lg"
							href="/settings/app/private"
							aria-label={t("added.meets.settings")}
						>
							<GearIcon weight="bold" class="size-5.5" />
						</Button>
					{/if}
					<Button
						variant="ghost"
						size="icon-lg"
						aria-label={t("added.meets.plan.title")}
						onclick={() => (planning = true)}
					>
						<PlusIcon weight="bold" class="size-5.5" />
					</Button>
				</div>
			</ProgressiveBlur>
		{/if}
		<div
			bind:this={container}
			data-slot="meets"
			{@attach scrollsToTopOnStatusBarTap}
			onscroll={() =>
				(meetsTab.scrollY[meetsTab.part] = container?.scrollTop ?? 0)}
			class={[
				"flex min-h-0 flex-1 scroll-pt-header-clear-15 flex-col gap-3 overflow-auto overscroll-contain px-4 pt-header-clear-15",
				className,
			]}
		>
			<div
				class={[
					"@container flex shrink-0 flex-col gap-4 pb-nav-clear",
					isMyMeets && "pt-2",
				]}
			>
				<InboxTabs />
				{#if !meetsLock.open}
					<LockedMeets onsetup={(code) => (newCode = code)} />
				{:else if meetsTab.part === "next"}
					{@render now()}
					<NextPart />
				{:else if meetsTab.part === "met"}
					{@render now()}
					<MetPart />
				{:else}
					<NoPart />
				{/if}
			</div>
		</div>
	</div>
</div>
{#if meetsLock.open}
	<PlanEditor plan={null} bind:open={planning} />
	<RecoveryCodeDialog
		bind:code={newCode}
		description={t("added.private.code.description")}
		onsaved={() =>
			void privateHistory
				.updateSettings({ codeSavedAt: Date.now() })
				.catch((error: unknown) => console.error(error))}
	/>
{/if}
