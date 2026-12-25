<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import MaskHappyIcon from "phosphor-svelte/lib/MaskHappyIcon";

	import * as Item from "#lib/components/ui/item/index.ts";
	import { t } from "#lib/i18n/index.ts";

	let attributes: import("svelte/elements").HTMLAttributes<HTMLElement> =
		$props();
</script>

<Item.Root variant="outline" {...attributes}>
	{#snippet child({ props })}
		<a href="/settings/moods" {...props}>
			<Item.Media>
				<MaskHappyIcon weight="fill" class="size-5 text-primary" />
			</Item.Media>
			<Item.Content class="min-w-0">
				<Item.Title class="truncate">
					{t("added.moods.title")}
				</Item.Title>
				<Item.Description>
					{t("added.moods.row")}
				</Item.Description>
			</Item.Content>
			<Item.Actions>
				<CaretRightIcon class="size-4" />
			</Item.Actions>
		</a>
	{/snippet}
</Item.Root>
