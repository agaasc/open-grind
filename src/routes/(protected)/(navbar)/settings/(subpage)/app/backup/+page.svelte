<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";

	import BackupSection from "#lib/components/archive/BackupSection.svelte";
	import SyncSection from "#lib/components/archive/SyncSection.svelte";
	import * as Item from "#lib/components/ui/item/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import { currentPlatform } from "#lib/platform/os.ts";
</script>

{#if currentPlatform() === "ios" && extra("sync")}
	<SyncSection />
{/if}
{#if extra("backup")}
	<BackupSection />
{/if}
{#snippet link({
	href,
	title,
	description,
}: {
	href: string;
	title: string;
	description: string;
})}
	<Item.Root variant="outline">
		{#snippet child({ props })}
			<a {href} {...props}>
				<Item.Content class="min-w-0">
					<Item.Title>{title}</Item.Title>
					<Item.Description>{description}</Item.Description>
				</Item.Content>
				<Item.Actions>
					<CaretRightIcon class="size-4" />
				</Item.Actions>
			</a>
		{/snippet}
	</Item.Root>
{/snippet}

{#if extra("backup") && extra("meets")}
	{@render link({
		href: "/settings/app/backup/export",
		title: t("added.mymeets.export.title"),
		description: t("added.mymeets.export.row"),
	})}
{/if}
{#if extra("favorites")}
	{@render link({
		href: "/settings/app/backup/favorites",
		title: t("added.favorites.title"),
		description: t("added.favorites.row"),
	})}
{/if}
{#if extra("oldChats")}
	{@render link({
		href: "/settings/app/backup/chats",
		title: t("added.oldChats.title"),
		description: t("added.oldChats.row"),
	})}
{/if}
