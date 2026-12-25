<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";

	import * as Item from "#lib/components/ui/item/index.ts";
	import { t } from "#lib/i18n/index.ts";

	let attributes: import("svelte/elements").HTMLAttributes<HTMLElement> =
		$props();
</script>

<Item.Root variant="outline" class="border-primary/50" {...attributes}>
	{#snippet child({ props })}
		<a href="/settings/history" {...props}>
			<Item.Media>
				<LockKeyIcon weight="fill" class="size-5 text-primary" />
			</Item.Media>
			<Item.Content class="min-w-0">
				<Item.Title class="truncate">
					{t("added.private.people.link")}
				</Item.Title>
				<Item.Description>
					{t("added.private.people.linkDescription")}
				</Item.Description>
			</Item.Content>
			<Item.Actions>
				<CaretRightIcon class="size-4" />
			</Item.Actions>
		</a>
	{/snippet}
</Item.Root>
