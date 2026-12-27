<script lang="ts">
	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { albumAccess } from "#lib/albums/album-access.svelte.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { t } from "#lib/i18n/index.ts";

	let asking = $state(false);
	let busy = $state(false);

	async function stopAll() {
		asking = false;
		busy = true;
		try {
			await albumAccess.stop(albumAccess.people);
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.albumAccess.stopFailed"), error });
		} finally {
			busy = false;
		}
	}
</script>

{#if !albumAccess.loading && !albumAccess.error && albumAccess.people.length > 0}
	<Button
		variant="destructive"
		size="lg"
		disabled={busy}
		aria-busy={busy}
		onclick={() => (asking = true)}
	>
		{#if busy}<Spinner />{/if}
		{t("added.albumList.all", {
			count: albumAccess.people.length,
		})}
	</Button>
{/if}

<AlertDialog.Root bind:open={asking}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{t("added.albumList.ask")}</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.albumList.askDescription", {
					count: albumAccess.people.length,
				})}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action
				variant="destructive"
				onclick={() => void stopAll()}
			>
				{t("added.albumList.confirm")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
