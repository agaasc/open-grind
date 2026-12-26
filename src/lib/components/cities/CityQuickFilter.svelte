<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";

	import { cities } from "#lib/cities/cities.svelte.ts";
	import { type CityChoice, NO_CITY, usedCities } from "#lib/cities/model.ts";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.ts";
	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";

	let {
		open = $bindable(),
		choice,
		onapply,
		onforall,
		withoutCity = 0,
	}: {
		open: boolean;
		choice: CityChoice;
		onapply: (choice: CityChoice) => void;
		/** Where the people shown can all be given one. */
		onforall?: () => void;
		/** How many of them would get it. */
		withoutCity?: number;
	} = $props();

	let draft = $state.raw<CityChoice>(null);
	$effect(() => {
		if (open) draft = choice;
	});

	const used = $derived(open ? usedCities(cities()) : []);

	dismissOnBackGesture({
		active: () => open,
		dismiss: () => (open = false),
	});
</script>

{#snippet option({
	key,
	name,
	region = "",
	count = null,
}: {
	key: string;
	name: string;
	region?: string;
	count?: number | null;
})}
	{@const chosen = draft === key}
	<button
		type="button"
		aria-pressed={chosen}
		onclick={() => (draft = chosen ? null : key)}
		class="flex min-h-15 w-full items-center gap-3 border-b px-2 py-2 text-start last:border-b-0"
	>
		<span class="flex min-w-0 flex-1 flex-col">
			<span
				class={["truncate font-medium", chosen && "text-primary"]}
				translate={key === NO_CITY ? undefined : "no"}
			>
				{name}
			</span>
			{#if region !== ""}
				<span
					class="truncate text-sm text-muted-foreground"
					translate="no"
				>
					{region}
				</span>
			{/if}
		</span>
		{#if count !== null}
			<span class="text-muted-foreground">{formatInteger(count)}</span>
		{/if}
		<span
			aria-hidden="true"
			class={[
				"grid size-6.5 shrink-0 place-items-center rounded-full",
				chosen
					? "bg-primary text-primary-foreground"
					: "border-2 border-muted-foreground/60",
			]}
		>
			{#if chosen}<CheckIcon weight="bold" class="size-4" />{/if}
		</span>
	</button>
{/snippet}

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
			<Drawer.Title>{t("added.city.title")}</Drawer.Title>
			<div class="flex-1"></div>
		</Drawer.Header>
		<Drawer.Body
			class="flex max-h-[60dvh] flex-col overflow-y-auto px-4 py-1"
			data-autofocus
		>
			{#if used.length === 0}
				<p class="px-1 py-4 text-muted-foreground">
					{t("added.city.empty")}
				</p>
			{:else}
				<p class="px-1 pb-2 text-sm text-muted-foreground">
					{t("added.city.yours")}
				</p>
				{#each used as { key, city, people } (key)}
					{@render option({
						...{ key, name: city.name, region: city.region },
						count: people.length,
					})}
				{/each}
				{@render option({ key: NO_CITY, name: t("added.city.noCity") })}
			{/if}
			{#if onforall}
				<Button
					variant="secondary"
					class="mt-3 h-auto min-h-14 shrink-0 flex-col gap-0.5 py-2.5"
					onclick={() => {
						open = false;
						onforall();
					}}
				>
					<span>{t("added.cityForAll.title")}</span>
					<span class="text-sm font-normal text-muted-foreground">
						{t("added.cityForAll.count", { count: withoutCity })}
					</span>
				</Button>
			{/if}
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
