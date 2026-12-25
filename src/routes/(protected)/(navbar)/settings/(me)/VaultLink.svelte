<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";

	import * as Item from "#lib/components/ui/item/index.ts";
	import { t } from "#lib/i18n/index.ts";

	let attributes: import("svelte/elements").HTMLAttributes<HTMLElement> =
		$props();
</script>

<Item.Root variant="outline" {...attributes}>
	{#snippet child({ props })}
		<a href="/settings/vault" {...props}>
			<Item.Media>
				<VaultIcon weight="fill" class="size-5 text-primary" />
			</Item.Media>
			<Item.Content class="min-w-0">
				<Item.Title class="truncate">
					{t("added.vault.title")}
				</Item.Title>
				<Item.Description>
					{t("added.vault.row")}
				</Item.Description>
			</Item.Content>
			<Item.Actions>
				<CaretRightIcon class="size-4" />
			</Item.Actions>
		</a>
	{/snippet}
</Item.Root>
