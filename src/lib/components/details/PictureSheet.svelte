<script lang="ts">
	import { extra } from "#lib/extras/extras.svelte.ts";
	import ArrowLeftIcon from "phosphor-svelte/lib/ArrowLeftIcon";
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import ImageIcon from "phosphor-svelte/lib/ImageIcon";
	import LockKeyIcon from "phosphor-svelte/lib/LockKeyIcon";
	import { untrack } from "svelte";
	import { toast } from "svelte-sonner";

	import UserAvatar from "#lib/components/profile/UserAvatar.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { ChatPhotos } from "#lib/details/chat-photos.svelte.ts";
	import type { Crop, OwnPicture } from "#lib/details/model.ts";
	import { copyOf, cropped, openPicture } from "#lib/details/picture.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { proxyMediaUrl } from "#lib/util/media.ts";
	import { describeVaultError } from "#lib/vault/describe.ts";
	import { vaultKnown } from "#lib/vault/known.svelte.ts";
	import { vaultMediaUrl } from "#lib/vault/store.ts";
	import { lookClass } from "#lib/vault/look.svelte.ts";
	import { vault } from "#lib/vault/vault.svelte.ts";
	import PictureCrop from "./PictureCrop.svelte";

	let {
		open = $bindable(),
		profileId,
		ourProfileId,
		name,
		onGrindr,
		current,
		onsave,
	}: {
		open: boolean;
		profileId: number;
		ourProfileId: number;
		name: string | null;
		/** The hash of his first photo there. */
		onGrindr: string | null;
		current: OwnPicture | null;
		/** Null takes it away. Answers whether it was saved. */
		onsave: (picture: OwnPicture | null) => Promise<boolean>;
	} = $props();

	type From = { vaultId: string } | { url: string };
	type Step = "chosen" | "choose" | "move";

	const MIDDLE: Crop = { x: 0.5, y: 0.5, zoom: 1 };

	let step = $state<Step>("choose");
	let key = $state<string | null>(null);
	let picked = $state.raw<From | null>(null);
	let moving = $state.raw<{ bitmap: ImageBitmap; full: string } | null>(null);
	let crop = $state.raw<Crop>(MIDDLE);
	let busy = $state(false);
	let chat = $state.raw<ChatPhotos | null>(null);

	const inVault = $derived(
		vault.items.filter(
			({ group, type }) =>
				group.profileId === profileId && type === "photo",
		),
	);
	const locked = $derived(vault.open ? 0 : vaultKnown.countFrom(profileId));

	$effect(() => {
		if (!open) return;
		untrack(() => {
			step = current === null ? "choose" : "chosen";
			key = null;
			picked = null;
			void vaultKnown.load();
			if (current === null) choose();
		});
		return () => {
			chat?.stop();
			chat = null;
			close();
		};
	});

	function close() {
		moving?.bitmap.close();
		moving = null;
	}

	function choose() {
		step = "choose";
		if (chat !== null) return;
		chat = new ChatPhotos({ profileId, ourProfileId });
		void chat.more();
	}

	async function unlock() {
		try {
			await vault.unlock();
		} catch (error) {
			console.error(error);
			toast.error(describeVaultError(error));
		}
	}

	async function move(from: From | { copy: string }, start: Crop) {
		if (busy) return;
		busy = true;
		try {
			const bitmap = await openPicture(from);
			close();
			moving = {
				bitmap,
				full: "copy" in from ? from.copy : copyOf(bitmap),
			};
			crop = start;
			step = "move";
		} catch (error) {
			console.error(error);
			toast.error(t("added.details.picture.openFailed"));
		} finally {
			busy = false;
		}
	}

	async function save(picture: OwnPicture | null) {
		if (busy) return;
		busy = true;
		try {
			if (await onsave(picture)) open = false;
		} finally {
			busy = false;
		}
	}

	function back() {
		if (step === "move" && picked !== null) step = "choose";
		else if (current === null) open = false;
		else step = "chosen";
		close();
	}
</script>

{#snippet tiles(photos: { key: string; src: string | null; from: From }[])}
	<ul class="grid grid-cols-3 gap-2">
		{#each photos as photo, index (photo.key)}
			{@const chosen = key === photo.key}
			<li>
				<button
					type="button"
					aria-pressed={chosen}
					aria-label={t("added.details.picture.photo", {
						number: formatInteger(index + 1),
					})}
					onclick={() => {
						key = photo.key;
						picked = photo.from;
					}}
					class={[
						"relative block aspect-square w-full overflow-hidden rounded-2xl bg-muted",
						{
							"ring-3 ring-primary ring-offset-2 ring-offset-background":
								chosen,
						},
					]}
				>
					<img
						src={photo.src}
						alt=""
						loading="lazy"
						draggable="false"
						class={[
							"size-full object-cover",
							"vaultId" in photo.from && lookClass(),
						]}
					/>
					{#if chosen}
						<span
							class="absolute end-1.5 top-1.5 grid size-6.5 place-items-center rounded-full bg-primary text-primary-foreground"
						>
							<CheckIcon weight="bold" class="size-4" />
						</span>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
{/snippet}

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[92dvh] flex-col"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header>
				<div class="relative">
					{#if step === "move" || (step === "choose" && current !== null)}
						<Button
							variant="ghost"
							size="icon-lg"
							class="absolute start-0 top-1/2 z-10 -translate-y-1/2"
							aria-label={t("added.phones.back")}
							onclick={back}
						>
							<ArrowLeftIcon class="size-5.5" />
						</Button>
					{/if}
					<ResponsiveDialog.Title class="px-12 text-center">
						{step === "move"
							? t("added.details.picture.move")
							: name
								? t("added.details.picture.of", { name })
								: t("added.details.picture.one")}
					</ResponsiveDialog.Title>
				</div>
			</ResponsiveDialog.Header>
			{#if step === "chosen" && current !== null}
				<ResponsiveDialog.Body
					class="flex flex-col gap-4 py-2"
					drawerClass="px-4"
					data-slot="picture-chosen"
				>
					<div class="flex justify-center gap-7 text-sm">
						<span class="flex flex-col items-center gap-2">
							<img
								src="data:image/jpeg;base64,{current.face}"
								alt=""
								class="size-26 rounded-full object-cover"
							/>
							<span class="text-muted-foreground">
								{t("added.details.picture.yourChoice")}
							</span>
						</span>
						<span class="flex flex-col items-center gap-2">
							<UserAvatar
								mediaHash={onGrindr}
								class="size-26 overflow-hidden rounded-full"
							/>
							<span class="text-muted-foreground">
								{t("added.details.picture.onGrindr")}
							</span>
						</span>
					</div>
					<p class="text-center text-sm text-muted-foreground">
						{t("added.details.picture.keptNote")}
					</p>
				</ResponsiveDialog.Body>
				<ResponsiveDialog.Footer>
					<Button size="lg" variant="secondary" onclick={choose}>
						{t("added.details.picture.another")}
					</Button>
					<Button
						size="lg"
						variant="secondary"
						disabled={busy}
						onclick={() => {
							picked = null;
							void move({ copy: current.full }, current.crop);
						}}
					>
						{t("added.details.picture.move")}
					</Button>
					<Button
						size="lg"
						variant="secondary"
						disabled={busy}
						onclick={() => void save(null)}
					>
						{t("added.details.picture.remove")}
					</Button>
				</ResponsiveDialog.Footer>
			{:else if step === "move" && moving !== null}
				{@const { bitmap, full } = moving}
				<ResponsiveDialog.Body
					class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-2"
					drawerClass="px-4"
				>
					<PictureCrop
						src="data:image/jpeg;base64,{full}"
						size={bitmap}
						bind:crop
					/>
				</ResponsiveDialog.Body>
				<ResponsiveDialog.Footer>
					<p class="text-center text-sm text-muted-foreground">
						{t("added.details.picture.note")}
					</p>
					<Button
						size="lg"
						disabled={busy}
						aria-busy={busy}
						onclick={() =>
							void save(cropped(bitmap, { full, crop }))}
					>
						{#if busy}<Spinner />{/if}
						{t("added.details.picture.use")}
					</Button>
				</ResponsiveDialog.Footer>
			{:else}
				<ResponsiveDialog.Body
					class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto py-2"
					drawerClass="px-4"
					data-autofocus
				>
					{#if extra("vault")}
						<section
							class="flex flex-col gap-2.5"
							data-slot="picture-vault"
						>
							<h3 class="flex items-center gap-2 font-semibold">
								<LockKeyIcon
									weight="bold"
									class="size-5 text-primary"
								/>
								{t("added.details.picture.vault")}
								{#if inVault.length > 0}
									<span
										class="font-normal text-muted-foreground"
									>
										{formatInteger(inVault.length)}
									</span>
								{/if}
							</h3>
							{#if locked > 0}
								<Button
									size="lg"
									variant="secondary"
									disabled={vault.opening}
									onclick={unlock}
								>
									{t("added.private.ownMedia.unlock", {
										count: locked,
									})}
								</Button>
							{:else if inVault.length === 0}
								<p class="text-sm text-muted-foreground">
									{t("added.details.picture.noVault")}
								</p>
							{:else}
								{@render tiles(
									inVault.map(({ id }) => ({
										key: `vault-${id}`,
										src: vaultMediaUrl({ id, small: true }),
										from: { vaultId: id },
									})),
								)}
							{/if}
						</section>
					{/if}
					{#if chat !== null}
						<section
							class="flex flex-col gap-2.5"
							data-slot="picture-chat"
						>
							<h3 class="flex items-center gap-2 font-semibold">
								<ImageIcon
									weight="bold"
									class="size-5 text-primary"
								/>
								{t("added.details.picture.chat")}
							</h3>
							{@render tiles(
								chat.photos.map(({ origin, url }) => ({
									key: `chat-${origin}`,
									src: proxyMediaUrl(url),
									from: { url },
								})),
							)}
							{#if chat.loading}
								<Spinner class="mx-auto size-6" />
							{:else if chat.failed}
								<p class="text-sm text-muted-foreground">
									{t("added.details.picture.chatFailed")}
								</p>
							{:else if chat.done && chat.photos.length === 0}
								<p class="text-sm text-muted-foreground">
									{t("added.details.picture.noChat")}
								</p>
							{/if}
							{#if !chat.loading && !chat.done}
								<Button
									variant="secondary"
									onclick={() => void chat?.more()}
								>
									{t("added.details.picture.older")}
								</Button>
							{/if}
						</section>
					{/if}
				</ResponsiveDialog.Body>
				<ResponsiveDialog.Footer>
					<Button
						size="lg"
						disabled={busy || picked === null}
						aria-busy={busy}
						onclick={() =>
							picked !== null && void move(picked, MIDDLE)}
					>
						{#if busy}<Spinner />{/if}
						{t("added.details.picture.next")}
					</Button>
				</ResponsiveDialog.Footer>
			{/if}
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
