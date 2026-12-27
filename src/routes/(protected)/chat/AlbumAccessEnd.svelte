<script lang="ts">
	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { getProfiles } from "#lib/api/users/profiles.ts";
	import { albumAccess } from "#lib/albums/album-access.svelte.ts";
	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import AlbumAccessLine from "./AlbumAccessLine.svelte";

	/** `listed` are those whose chats are shown above already. */
	let { listed }: { listed: ReadonlySet<number> } = $props();

	const SHOWN_AT_ONCE = 30;

	let shown = $state(SHOWN_AT_ONCE);
	let asking = $state(false);
	let busy = $state(false);

	const others = $derived(
		albumAccess.people.filter((profileId) => !listed.has(profileId)),
	);
	const visible = $derived(others.slice(0, shown));

	type Face = { name: string | null; photo: string | null };
	let asked = $state.raw<ReadonlyMap<number, Face>>(new Map());
	const cached = $derived(
		new Map(
			(chatCache()?.chats ?? []).map(({ profileId, name, photo }) => [
				profileId,
				{ name, photo },
			]),
		),
	);

	$effect(() => {
		const unknown = visible.filter((id) => !asked.has(id));
		if (unknown.length === 0) return;
		let current = true;
		getProfiles(unknown)
			.catch((error: unknown) => {
				console.error(error);
				return [];
			})
			.then((profiles) => {
				if (!current) return;
				const found = new Map<number, Face>(
					unknown.map((id) => [id, { name: null, photo: null }]),
				);
				for (const { profileId, displayName, medias } of profiles)
					found.set(profileId, {
						name: displayName,
						photo: medias[0]?.mediaHash ?? null,
					});
				asked = new Map([...asked, ...found]);
			});
		return () => (current = false);
	});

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

<div class="flex flex-col gap-4 py-4" data-slot="album-access-end">
	{#if albumAccess.loading}
		<div class="flex flex-col items-center gap-2 py-6" role="status">
			<Spinner class="size-7" />
			<p class="text-sm text-muted-foreground">
				{t("added.albumList.checking")}
			</p>
		</div>
	{:else if albumAccess.error}
		<ApiErrorDisplay
			error={albumAccess.error}
			onRetry={() => void albumAccess.load()}
		/>
	{:else if albumAccess.people.length === 0}
		<p class="py-8 text-center text-muted-foreground" role="status">
			{t("added.albumList.nobody")}
		</p>
	{:else}
		{#if others.length > 0}
			<section class="flex flex-col gap-1">
				<h2 class="px-1 font-semibold">
					{t("added.albumList.others", {
						total: formatInteger(others.length),
					})}
				</h2>
				{#each visible as id (id)}
					{@const face = cached.get(id) ?? asked.get(id)}
					<div class="rounded-2xl border">
						<a
							href="/profile/{id}"
							class="flex items-center gap-3 px-3 pt-3 font-medium"
						>
							<UserAvatar
								mediaHash={face?.photo ?? null}
								class="size-12 shrink-0 overflow-hidden rounded-xl"
							/>
							<span class="truncate" translate="no">
								{face?.name || t("common.someone")}
							</span>
						</a>
						<AlbumAccessLine
							profileId={id}
							name={face?.name ?? null}
						/>
					</div>
				{/each}
				{#if others.length > shown}
					<Button
						variant="ghost"
						onclick={() => (shown += SHOWN_AT_ONCE)}
					>
						{t("added.oldChats.more")}
					</Button>
				{/if}
			</section>
		{/if}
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
</div>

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
