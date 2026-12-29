<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import LinkIcon from "phosphor-svelte/lib/LinkIcon";
	import StarIcon from "phosphor-svelte/lib/StarIcon";
	import { untrack } from "svelte";

	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import {
		markNames,
		noNames,
		relationNames,
	} from "#lib/private-history/describe.ts";
	import {
		filtersHistory,
		hidable,
		hiding,
		type HistoryFilter,
		journalMarks,
		NO_HISTORY_FILTER,
		togglingMark,
	} from "#lib/private-history/history-filter.ts";
	import StatusIcon from "./StatusIcon.svelte";

	let {
		open = $bindable(),
		filter,
		onapply,
		canHide = false,
	}: {
		open: boolean;
		/** Browse leaves out everyone who is a no already. */
		canHide?: boolean;
		filter: HistoryFilter;
		onapply: (filter: HistoryFilter) => void;
	} = $props();

	const NAMES = {
		...markNames,
		...relationNames,
		noMe: noNames.me,
		noHim: noNames.him,
		prospects: "added.private.filter.prospects",
		favorite: "added.private.favorite",
		inJournal: "added.private.filter.inJournal",
	} as const;

	let draft = $state.raw(NO_HISTORY_FILTER);
	$effect(() => {
		// Only as it opens, or what is chosen here would be lost again.
		if (open) untrack(() => (draft = filter));
	});

	dismissOnBackGesture({
		active: () => open,
		dismiss: () => (open = false),
	});
</script>

<Drawer.Root bind:open>
	<Drawer.Content class="mx-auto max-w-160">
		<Drawer.Header class="flex flex-row items-center justify-between">
			<div class="flex flex-1 justify-start">
				<Button
					variant="link"
					disabled={!filtersHistory(draft)}
					onclick={() => (draft = NO_HISTORY_FILTER)}
				>
					{t("browse.filters.reset")}
				</Button>
			</div>
			<Drawer.Title>{t("added.private.filter.title")}</Drawer.Title>
			<div class="flex-1"></div>
		</Drawer.Header>
		<Drawer.Body
			class="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto px-4 py-1"
			data-autofocus
		>
			{#if canHide}
				<div class="flex shrink-0 flex-col gap-2">
					{#each hidable as status (status)}
						<SwitchField
							title={t(`added.private.filter.hide.${status}`)}
							bind:checked={
								() => draft.hide.includes(status),
								(on) => (draft = hiding(draft, { status, on }))
							}
						/>
					{/each}
				</div>
			{/if}
			<h3 class="px-2 text-sm text-muted-foreground">
				{t("added.private.filter.only")}
			</h3>
			<div
				role="group"
				aria-label={t("added.private.filter.only")}
				class="flex flex-col"
			>
				{#each journalMarks as mark (mark)}
					{@const chosen = draft.marks.includes(mark)}
					<button
						type="button"
						aria-pressed={chosen}
						onclick={() => (draft = togglingMark(draft, mark))}
						class="flex min-h-14 w-full items-center gap-3 border-b px-2 py-2 text-start last:border-b-0"
					>
						{#if mark === "favorite"}
							<StarIcon
								weight="fill"
								class="size-6 shrink-0 text-favorite"
							/>
						{:else if mark === "inJournal"}
							<LinkIcon weight="bold" class="size-6 shrink-0" />
						{:else if mark === "planned" || mark === "met" || mark === "again" || mark === "never"}
							<StatusIcon
								status={mark}
								named={false}
								class="size-6 shrink-0"
							/>
						{:else}
							<span class="size-6 shrink-0"></span>
						{/if}
						<span class="min-w-0 flex-1 font-medium">
							{t(NAMES[mark])}
						</span>
						<span
							aria-hidden="true"
							class={[
								"grid size-6.5 shrink-0 place-items-center rounded-full",
								chosen
									? "bg-primary text-primary-foreground"
									: "border-2 border-muted-foreground/60",
							]}
						>
							{#if chosen}
								<CheckIcon weight="bold" class="size-4" />
							{/if}
						</span>
					</button>
				{/each}
			</div>
		</Drawer.Body>
		<Drawer.Footer>
			<Drawer.Close
				class={buttonVariants({ variant: "default" })}
				onclick={() => onapply(draft)}
			>
				{t("browse.filters.apply")}
			</Drawer.Close>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>
