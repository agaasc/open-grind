<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import DotsThreeVerticalIcon from "phosphor-svelte/lib/DotsThreeVerticalIcon";
	import TrashIcon from "phosphor-svelte/lib/TrashIcon";
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";
	import { toast } from "svelte-sonner";

	import { getMyAlbumsState } from "#lib/albums/my-albums-state.svelte.ts";
	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { deleteAlbum, getAlbumContent } from "#lib/api/messaging/albums.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.ts";
	import SaveToVaultDialog, {
		type Savable,
	} from "#lib/components/vault/SaveToVaultDialog.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { proxyMediaUrl } from "#lib/util/media.ts";
	import { albumSources, myAlbumGroup } from "#lib/vault/sources.ts";
	import { leaveDeletedPages } from "#lib/util/deleted-pages.ts";

	let {
		albumId,
		ourProfileId,
		saving = false,
	}: { albumId: number; ourProfileId: number; saving?: boolean } = $props();

	let confirming = $state(false);
	let savingToVault = $state(false);

	async function savable(): Promise<Savable> {
		const album = await getAlbumContent(albumId);
		const thumbs = new Map(
			album.content.map(({ contentId, thumbUrl }) => [
				String(contentId),
				proxyMediaUrl(thumbUrl),
			]),
		);
		return {
			group: myAlbumGroup(album),
			items: albumSources(album.content).map((source) => ({
				...source,
				thumb: thumbs.get(source.origin) ?? "",
			})),
		};
	}
	let deleting = $state(false);

	async function remove() {
		deleting = true;
		try {
			await deleteAlbum({ albumId });
			getMyAlbumsState(ourProfileId).remove(albumId);
			toast.success(t("media.albums.editor.menu.deleted"));
			leaveDeletedPages({
				pathnames: [`/settings/albums/${albumId}`],
				parent: "/settings/albums",
			});
		} catch (error) {
			console.error(error);
			showErrorToast({
				label: t("media.albums.editor.menu.errors.deleteFailed"),
				error,
			});
		} finally {
			deleting = false;
		}
	}
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant="ghost"
				size="icon-lg"
				class="size-12"
				aria-label={t("media.albums.editor.menu.a11y.trigger")}
				disabled={deleting || saving}
			>
				<DotsThreeVerticalIcon class="size-6" />
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end">
		{#if extra("vault")}
			<DropdownMenu.Item onSelect={() => (savingToVault = true)}>
				<VaultIcon class="size-5" />
				{t("added.vault.save.action")}
			</DropdownMenu.Item>
		{/if}
		<DropdownMenu.Item
			variant="destructive"
			onSelect={() => (confirming = true)}
		>
			<TrashIcon class="size-5" />
			{t("media.albums.editor.menu.delete")}
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>
<SaveToVaultDialog bind:open={savingToVault} load={savable} />
<AlertDialog.Root bind:open={confirming}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("media.albums.editor.menu.confirm.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("media.albums.editor.menu.confirm.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel size="lg" data-autofocus>
				{t("common.actions.cancel")}
			</AlertDialog.Cancel>
			<AlertDialog.Action
				variant="destructive"
				size="lg"
				onclick={() => {
					confirming = false;
					void remove();
				}}
			>
				{t("common.actions.delete")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
