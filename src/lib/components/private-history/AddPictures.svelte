<script lang="ts">
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";
	import { SvelteSet } from "svelte/reactivity";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import VaultTile from "#lib/components/vault/VaultTile.svelte";
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		addToVault,
		allPictures,
		pictureUrl,
	} from "#lib/mymeets/album.svelte.ts";
	import { setShownWith } from "#lib/mymeets/together.svelte.ts";
	import { pickMultipleMedia } from "#lib/platform/media-picker.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";

	/** Photos for a person or for a meet, new ones or from the vault. */
	let {
		personId = null,
		meetingId = null,
		open = $bindable(),
	}: {
		personId?: string | null;
		meetingId?: string | null;
		open: boolean;
	} = $props();

	const PAGE = 60;

	let busy = $state(false);
	let choosing = $state(false);
	let most = $state(PAGE);
	const chosen = new SvelteSet<string>();
	const showWith = $derived(personId ?? meetingId ?? "");
	const pictures = $derived(
		choosing
			? allPictures().filter(
					(picture) => !picture.with.includes(showWith),
				)
			: [],
	);

	$effect(() => {
		if (open) return;
		choosing = false;
		most = PAGE;
		chosen.clear();
	});

	const failed = (error: unknown) => {
		console.error(error);
		toast.error(describePrivateError(error));
	};
	async function run(work: () => Promise<void>) {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			failed(error);
		} finally {
			busy = false;
		}
	}

	const pickNew = () =>
		run(async () => {
			const picked = await pickMultipleMedia("media");
			// One by one, so that a broken one does not cost the others.
			for (const media of picked)
				try {
					if (personId === null)
						await addToVault({ media, showWith: meetingId });
					else await privateHistory.addMedia({ personId, media });
				} catch (error) {
					failed(error);
				}
			if (picked.length > 0) open = false;
		});
	const openVault = () =>
		run(async () => {
			await vault.unlock();
			choosing = true;
		});
	const add = () =>
		run(async () => {
			for (const { id, owner } of pictures.filter((one) =>
				chosen.has(one.id),
			))
				await setShownWith({
					...{ media: id, id: showWith, on: true, owner },
				});
			open = false;
		});
</script>

<ResponsiveDialog.Root bind:open dismissible={!busy}>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex max-h-[85dvh] flex-col gap-4">
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.mymeets.photo.add")}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-2.5 pb-2"
				drawerClass="px-4"
			>
				{#if !choosing}
					<Button size="lg" disabled={busy} onclick={pickNew}>
						{#if busy}<Spinner />{:else}
							<ImagesIcon weight="bold" />
						{/if}
						{t("added.mymeets.photo.fromPhotos")}
					</Button>
					{#if extra("vault") && showWith !== ""}
						<Button
							size="lg"
							variant="secondary"
							disabled={busy}
							onclick={openVault}
						>
							<VaultIcon weight="bold" />
							{t("added.mymeets.photo.fromVault")}
						</Button>
					{/if}
				{:else if pictures.length === 0}
					<p class="py-8 text-center" role="status">
						{t("added.vault.empty")}
					</p>
				{:else}
					<ul class="grid grid-cols-3 gap-1.5">
						{#each pictures.slice(0, most) as picture, index (picture.id)}
							<li>
								<VaultTile
									src={pictureUrl(
										picture,
										picture.type === "photo",
									)}
									video={picture.type === "video"}
									label={t(
										picture.type === "video"
											? "added.vault.video"
											: "added.vault.photo",
										{ number: formatInteger(index + 1) },
									)}
									selected={chosen.has(picture.id)}
									onclick={() => {
										if (!chosen.delete(picture.id))
											chosen.add(picture.id);
									}}
								/>
							</li>
						{/each}
					</ul>
					{#if pictures.length > most}
						<Button variant="ghost" onclick={() => (most += PAGE)}>
							{t("added.oldChats.more")}
						</Button>
					{/if}
				{/if}
			</ResponsiveDialog.Body>
			{#if choosing && pictures.length > 0}
				<ResponsiveDialog.Footer drawerClass="pt-0">
					<Button
						size="lg"
						disabled={chosen.size === 0}
						aria-busy={busy}
						onclick={add}
					>
						{t("added.private.album.add")}
					</Button>
				</ResponsiveDialog.Footer>
			{/if}
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
