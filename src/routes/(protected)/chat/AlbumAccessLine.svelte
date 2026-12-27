<script lang="ts">
	import LockOpenIcon from "phosphor-svelte/lib/LockOpenIcon";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { albumAccess } from "#lib/albums/album-access.svelte.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";

	/** Which albums he can open, and the way to take them back. */
	let { profileId, name }: { profileId: number; name: string | null } =
		$props();

	let busy = $state(false);
	const names = $derived(
		albumAccess
			.seenBy(profileId)
			.map(({ albumName }) => albumName || t("added.albumList.unnamed"))
			.join(", "),
	);

	async function stop() {
		busy = true;
		try {
			await albumAccess.stop([profileId]);
			toast.success(
				name
					? t("added.albumAccess.stopped", { name })
					: t("added.albumAccess.stoppedUnnamed"),
			);
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.albumAccess.stopFailed"), error });
		} finally {
			busy = false;
		}
	}
</script>

{#if names !== ""}
	<div
		data-slot="album-access-line"
		class="flex items-center gap-2 px-3 pt-1 pb-3 text-sm"
	>
		<LockOpenIcon weight="bold" class="size-4 shrink-0 text-primary" />
		<span class="line-clamp-2 min-w-0 flex-1" translate="no">{names}</span>
		<Button
			variant="secondary"
			disabled={busy}
			aria-busy={busy}
			onclick={() => void stop()}
		>
			{t("added.albumAccess.stop")}
		</Button>
	</div>
{/if}
