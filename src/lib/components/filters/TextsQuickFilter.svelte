<script lang="ts">
	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import type { TextsChoice } from "#lib/chat/texts-filter.ts";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.ts";
	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import { knowsEveryChat } from "#lib/private-history/texted.svelte.ts";

	let {
		open = $bindable(),
		choice,
		choices,
		onapply,
	}: {
		open: boolean;
		choice: TextsChoice | null;
		choices: readonly TextsChoice[];
		onapply: (choice: TextsChoice | null) => void;
	} = $props();

	let draft = $state.raw<TextsChoice | null>(null);
	$effect(() => {
		if (open) draft = choice;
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
					disabled={draft === null}
					onclick={() => (draft = null)}
				>
					{t("browse.filters.reset")}
				</Button>
			</div>
			<Drawer.Title>{t("added.textsFilter.title")}</Drawer.Title>
			<div class="flex-1"></div>
		</Drawer.Header>
		<Drawer.Body class="flex flex-col gap-4 px-4 py-1" data-autofocus>
			<ChoiceChips
				label={t("added.textsFilter.title")}
				options={choices.map((value) => ({
					value,
					name: t(`added.textsFilter.${value}`),
				}))}
				selected={draft === null ? [] : [draft]}
				onToggle={(value) => (draft = draft === value ? null : value)}
			/>
			{#if chatCache() === null}
				<p class="px-1 text-sm text-destructive" role="status">
					{t("added.textsFilter.cacheOff")}
				</p>
			{:else if !knowsEveryChat()}
				<p class="px-1 text-sm text-destructive" role="status">
					{t("added.textsFilter.chatsMissing")}
				</p>
			{/if}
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
