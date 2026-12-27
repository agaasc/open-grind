<script module lang="ts">
	import type { MessageKey } from "#lib/i18n/index.ts";
	import type { AlbumExpirationType } from "#lib/model/messaging/albums.ts";

	const names = {
		INDEFINITE: "added.albumLimit.none",
		ONCE: "added.albumLimit.once",
		TEN_MINUTES: "added.albumLimit.tenMinutes",
		ONE_HOUR: "added.albumLimit.oneHour",
		ONE_DAY: "added.albumLimit.oneDay",
	} as const satisfies Record<AlbumExpirationType, MessageKey>;
	const limits = Object.keys(names) as AlbumExpirationType[];
</script>

<script lang="ts">
	import TimerIcon from "phosphor-svelte/lib/TimerIcon";

	import { buttonVariants } from "#lib/components/ui/button/index.ts";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.ts";
	import { t } from "#lib/i18n/index.ts";

	let { limit = $bindable() }: { limit: AlbumExpirationType } = $props();

	const limited = $derived(limit !== "INDEFINITE");
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		class={[
			buttonVariants({ variant: "secondary", size: "lg" }),
			"shadow-lg",
			limited &&
				"bg-popover-foreground! text-popover! hover:bg-popover-foreground/80!",
		]}
		aria-label={`${t("added.albumLimit.title")}: ${t(names[limit])}`}
	>
		<TimerIcon weight={limited ? "fill" : "regular"} class="size-5" />
		{t(names[limit])}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content side="top" align="start" class="w-60">
		<DropdownMenu.Label>{t("added.albumLimit.title")}</DropdownMenu.Label>
		<DropdownMenu.RadioGroup bind:value={limit}>
			{#each limits as value (value)}
				<DropdownMenu.RadioItem {value} class="min-h-11">
					{t(names[value])}
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>
