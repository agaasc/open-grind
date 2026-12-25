<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import UserSwitchIcon from "phosphor-svelte/lib/UserSwitchIcon";
	import { onMount } from "svelte";

	import { otherAccounts } from "#lib/accounts/accounts.ts";
	import * as Item from "#lib/components/ui/item/index.ts";
	import { t } from "#lib/i18n/index.ts";

	let attributes: import("svelte/elements").HTMLAttributes<HTMLElement> =
		$props();

	let others = $state(0);

	onMount(() => {
		otherAccounts()
			.then(({ length }) => (others = length))
			.catch(console.error);
	});
</script>

<Item.Root variant="outline" {...attributes}>
	{#snippet child({ props })}
		<a href="/settings/accounts" {...props}>
			<Item.Media>
				<UserSwitchIcon weight="fill" class="size-5" />
			</Item.Media>
			<Item.Content class="min-w-0">
				<Item.Title class="truncate">
					{t("added.accounts.row")}
				</Item.Title>
				<Item.Description>
					{others === 0
						? t("added.accounts.rowAlone")
						: t("added.accounts.rowOthers", { count: others })}
				</Item.Description>
			</Item.Content>
			<Item.Actions>
				<CaretRightIcon class="size-4" />
			</Item.Actions>
		</a>
	{/snippet}
</Item.Root>
