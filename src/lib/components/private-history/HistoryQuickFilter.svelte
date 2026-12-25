<script lang="ts">
	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import { statusNames } from "#lib/private-history/describe.ts";
	import {
		filtersHistory,
		type HistoryFilter,
		NO_HISTORY_FILTER,
	} from "#lib/private-history/history-filter.ts";
	import { personStatuses } from "#lib/private-history/model.ts";
	import { knowsEveryChat } from "#lib/private-history/texted.svelte.ts";
	import ChoiceChips from "./ChoiceChips.svelte";

	let {
		open = $bindable(),
		filter,
		inbox = false,
		onapply,
	}: {
		open: boolean;
		filter: HistoryFilter;
		/** Everyone in the inbox was texted, so there it is not asked. */
		inbox?: boolean;
		onapply: (filter: HistoryFilter) => void;
	} = $props();

	/** Only one of them makes sense at a time. */
	const TEXTS = {
		texted: {
			name: "added.private.filter.texted",
			texted: true,
			replied: null,
		},
		notTexted: {
			name: "added.private.filter.notTexted",
			texted: false,
			replied: null,
		},
		replied: {
			name: "added.private.filter.replied",
			texted: null,
			replied: true,
		},
		noReply: {
			name: "added.private.filter.noReply",
			texted: null,
			replied: false,
		},
	} as const;
	type TextChoice = keyof typeof TEXTS;
	const ALL_IN_INBOX = { texted: true, notTexted: true };

	let draft = $state.raw(NO_HISTORY_FILTER);
	const chosenText = $derived(
		(Object.keys(TEXTS) as TextChoice[]).find(
			(value) =>
				(draft.texted !== null || draft.replied !== null) &&
				TEXTS[value].texted === draft.texted &&
				TEXTS[value].replied === draft.replied,
		) ?? null,
	);
	$effect(() => {
		if (open) draft = filter;
	});

	dismissOnBackGesture({
		active: () => open,
		dismiss: () => (open = false),
	});
</script>

{#snippet title(text: string)}
	<h3 class="px-1 text-sm font-medium">{text}</h3>
{/snippet}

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
		<Drawer.Body class="flex flex-col gap-4 px-4 py-1" data-autofocus>
			<section class="flex flex-col gap-2">
				{@render title(t("added.private.filter.hookups"))}
				<ChoiceChips
					label={t("added.private.filter.hookups")}
					options={[
						{
							value: "hookedUp",
							name: t("added.private.filter.hookedUp"),
						},
					]}
					selected={draft.hookedUp ? ["hookedUp"] : []}
					onToggle={() =>
						(draft = { ...draft, hookedUp: !draft.hookedUp })}
				/>
			</section>
			<section class="flex flex-col gap-2">
				{@render title(t("added.private.filter.texts"))}
				<ChoiceChips
					label={t("added.private.filter.texts")}
					options={(Object.keys(TEXTS) as TextChoice[])
						.filter((value) => !inbox || !(value in ALL_IN_INBOX))
						.map((value) => ({
							value,
							name: t(TEXTS[value].name),
						}))}
					selected={chosenText === null ? [] : [chosenText]}
					onToggle={(value) => {
						const { texted, replied } =
							chosenText === value
								? NO_HISTORY_FILTER
								: TEXTS[value];
						draft = { ...draft, texted, replied };
					}}
				/>
				{#if chosenText !== null && !knowsEveryChat()}
					<p class="px-1 text-sm text-destructive" role="status">
						{t("added.private.filter.chatsMissing")}
					</p>
				{/if}
			</section>
			<section class="flex flex-col gap-2">
				{@render title(t("added.private.filter.status"))}
				<ChoiceChips
					label={t("added.private.filter.status")}
					options={personStatuses.map((value) => ({
						value,
						name: t(statusNames[value]),
					}))}
					selected={draft.statuses}
					onToggle={(status) =>
						(draft = {
							...draft,
							statuses: draft.statuses.includes(status)
								? draft.statuses.filter((one) => one !== status)
								: [...draft.statuses, status],
						})}
				/>
			</section>
			<p class="px-1 text-sm text-muted-foreground">
				{t("added.private.filter.note")}
			</p>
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
