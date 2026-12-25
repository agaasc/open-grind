<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";

	import BackupSection from "#lib/components/archive/BackupSection.svelte";
	import SyncSection from "#lib/components/archive/SyncSection.svelte";
	import * as Item from "#lib/components/ui/item/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { currentPlatform } from "#lib/platform/os.ts";
</script>

{#if currentPlatform() === "ios"}
	<SyncSection />
{/if}
<BackupSection />
<Item.Root variant="outline">
	{#snippet child({ props })}
		<a href="/settings/app/backup/favorites" {...props}>
			<Item.Content class="min-w-0">
				<Item.Title>{t("added.favorites.title")}</Item.Title>
				<Item.Description>
					{t("added.favorites.row")}
				</Item.Description>
			</Item.Content>
			<Item.Actions>
				<CaretRightIcon class="size-4" />
			</Item.Actions>
		</a>
	{/snippet}
</Item.Root>
