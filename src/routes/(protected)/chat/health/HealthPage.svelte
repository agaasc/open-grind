<script lang="ts">
	import GearIcon from "phosphor-svelte/lib/GearIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";

	import AddSheet from "#lib/components/health/bottoming/AddSheet.svelte";
	import MedicineEditor from "#lib/components/health/MedicineEditor.svelte";
	import TestDayEditor from "#lib/components/health/TestDayEditor.svelte";
	import ProgressiveBlur from "#lib/components/shared/ProgressiveBlur.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import {
		healthLock,
		healthParts,
		healthTab,
	} from "#lib/health/health.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import { isMyMeets } from "#lib/mymeets/here.ts";
	import { scrollsToTopOnStatusBarTap } from "#lib/platform/status-bar-tap.ts";
	import { restoreScrollOnce } from "#lib/util/scroll-restore.svelte.ts";
	import { topChrome } from "#lib/util/screen-chrome.svelte.ts";
	import InboxTabs from "../InboxTabs.svelte";
	import HistoryPart from "./HistoryPart.svelte";
	import LockedHealth from "./LockedHealth.svelte";
	import TestsPart from "./TestsPart.svelte";
	import TodayPart from "./TodayPart.svelte";

	let {
		side = null,
		class: className,
	}: {
		/** On a wide screen today is at the start, and the rest beside it. */
		side?: "start" | "end" | null;
		class?: import("svelte/elements").ClassValue;
	} = $props();

	const parts = $derived(
		healthParts.filter(
			(part) =>
				side === null || (part === "today") === (side === "start"),
		),
	);
	const shown = $derived(
		parts.includes(healthTab.part) ? healthTab.part : parts[0]!,
	);
	/** What the button at the top adds. */
	const adds = $derived(
		shown === "today" || side === null
			? shown === "tests"
				? "test"
				: "medicine"
			: "test",
	);

	let addingMedicine = $state(false);
	let addingTest = $state(false);
	let adding = $state(false);

	let container: HTMLDivElement | null = $state(null);
	restoreScrollOnce({
		container: () => container,
		state: {
			get loading() {
				return !healthLock.open;
			},
			error: null,
			get scrollY() {
				return healthTab.scrollY[shown];
			},
		},
	});
</script>

<div class="flex h-full w-full min-w-list-rail flex-col">
	<div class="relative flex min-h-0 flex-1 flex-col" data-side={side}>
		{#if healthLock.open}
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
						aria-label={t("added.health.parts")}
						data-scroll-intent="x"
						class="scrollbar-thin flex min-w-0 flex-1 gap-1.5 overflow-x-auto"
					>
						{#each parts as part (part)}
							<button
								type="button"
								aria-pressed={shown === part}
								onclick={() => {
									healthTab.part = part;
									container?.scrollTo({ top: 0 });
								}}
								class="min-h-10 rounded-full bg-secondary px-4 text-sm font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground"
							>
								{t(`added.health.part.${part}`)}
							</button>
						{/each}
					</div>
					{#if !isMyMeets && side !== "end"}
						<Button
							variant="ghost"
							size="icon-lg"
							href="/settings/health"
							aria-label={t("added.health.settings.title")}
						>
							<GearIcon weight="bold" class="size-5.5" />
						</Button>
					{/if}
					<Button
						variant="ghost"
						size="icon-lg"
						aria-label={t(
							adds === "test"
								? "added.health.test.title"
								: "added.health.bottom.add",
						)}
						onclick={() => {
							if (adds === "test") addingTest = true;
							else adding = true;
						}}
					>
						<PlusIcon weight="bold" class="size-5.5" />
					</Button>
				</div>
			</ProgressiveBlur>
		{/if}
		<div
			bind:this={container}
			data-slot="health"
			{@attach scrollsToTopOnStatusBarTap}
			onscroll={() =>
				(healthTab.scrollY[shown] = container?.scrollTop ?? 0)}
			class={[
				"flex min-h-0 flex-1 scroll-pt-header-clear-15 flex-col gap-3 overflow-auto overscroll-contain px-4 pt-header-clear-15",
				className,
			]}
		>
			<div
				class={[
					"flex shrink-0 flex-col gap-4 pb-nav-clear",
					isMyMeets && "pt-2",
				]}
			>
				{#if side !== "end"}<InboxTabs />{/if}
				{#if !healthLock.open}
					{#if side !== "end"}<LockedHealth />{/if}
				{:else if shown === "today"}
					<TodayPart onadd={() => (addingMedicine = true)} />
				{:else if shown === "tests"}
					<TestsPart onadd={() => (addingTest = true)} />
				{:else}
					<HistoryPart />
				{/if}
			</div>
		</div>
	</div>
</div>
{#if healthLock.open}
	<AddSheet
		bind:open={adding}
		onmedicine={() => (addingMedicine = true)}
		ontest={() => (addingTest = true)}
	/>
	<MedicineEditor medicine={null} bind:open={addingMedicine} />
	<TestDayEditor test={null} bind:open={addingTest} />
{/if}
