<script lang="ts">
	import ImageIcon from "phosphor-svelte/lib/ImageIcon";
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";
	import VideoCameraIcon from "phosphor-svelte/lib/VideoCameraIcon";

	import { chatCacheEnabled } from "#lib/chat-cache/chat-cache.svelte.ts";
	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { importAll, saveAll } from "#lib/vault/save-from-chats.svelte.ts";

	const plan = $derived(
		importAll.phase.name === "ready" ? importAll.phase.plan : null,
	);
	/** Those in an album count with it, as they do when all is saved. */
	const inAlbums = (kind: "photos" | "videos") =>
		(plan?.albums ?? []).reduce((sum, album) => sum + album[kind], 0);
	const about = (bytes: number) =>
		t("added.vault.importAll.sizeAbout", {
			size: describeCacheSize(bytes),
		});
</script>

<ResponsiveDialog.Root
	bind:open={
		() => plan !== null,
		(open) => {
			if (!open) importAll.dismiss();
		}
	}
>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex flex-col gap-4">
			{#if plan !== null}
				{@const { bytesHere, bytesToLoad, free } = plan}
				{@const size = bytesHere + bytesToLoad}
				{@const nothing = plan.photos + plan.videos === 0}
				<ResponsiveDialog.Header drawerClass="p-0">
					<ResponsiveDialog.Title>
						{t(
							nothing
								? "added.vault.importAll.nothing"
								: "added.vault.importAll.ask",
						)}
					</ResponsiveDialog.Title>
				</ResponsiveDialog.Header>
				<ResponsiveDialog.Body
					class="flex flex-col gap-4 pb-4"
					drawerClass="px-4"
					data-slot="import-all-question"
				>
					{#if nothing}
						<p class="text-muted-foreground">
							{t("added.vault.importAll.nothingNote")}
						</p>
					{:else}
						<div class="grid grid-cols-3 gap-2">
							{#each [["photos", ImageIcon, plan.photos - inAlbums("photos")], ["videos", VideoCameraIcon, plan.videos - inAlbums("videos")], ["albums", ImagesIcon, plan.albums.length]] as const as [kind, Icon, count] (kind)}
								<div
									class="flex flex-col items-center gap-0.5 rounded-2xl bg-secondary px-2 py-3"
									data-kind={kind}
								>
									<Icon
										weight="bold"
										class="size-6 text-primary"
									/>
									<span class="text-xl font-semibold">
										{formatInteger(count)}
									</span>
									<span class="text-sm text-muted-foreground">
										{t(
											`added.vault.fromChats.result.${kind}`,
										)}
									</span>
								</div>
							{/each}
						</div>
						{#if plan.albums.length > 0}
							<p
								class="text-center text-sm text-muted-foreground"
							>
								{t("added.vault.importAll.inAll", {
									count: plan.photos + plan.videos,
								})}
							</p>
						{/if}
						<dl class="flex flex-col text-sm">
							<div
								class="flex min-h-12 items-center justify-between gap-3 border-b text-lg font-semibold"
							>
								<dt>{t("added.vault.importAll.size")}</dt>
								<dd data-slot="import-all-size">
									{bytesToLoad === 0
										? describeCacheSize(size)
										: about(size)}
								</dd>
							</div>
							<div
								class="flex min-h-10 items-center justify-between gap-3"
							>
								<dt class="text-muted-foreground">
									{t("added.vault.importAll.here")}
								</dt>
								<dd>{describeCacheSize(bytesHere)}</dd>
							</div>
							{#if bytesToLoad > 0}
								<div
									class="flex min-h-10 items-center justify-between gap-3"
								>
									<dt class="text-muted-foreground">
										{t("added.vault.importAll.toLoad")}
									</dt>
									<dd>{about(bytesToLoad)}</dd>
								</div>
							{/if}
							{#if free !== null}
								<div
									class="flex min-h-10 items-center justify-between gap-3"
								>
									<dt class="text-muted-foreground">
										{t("added.vault.importAll.free")}
									</dt>
									<dd>{describeCacheSize(free)}</dd>
								</div>
							{/if}
						</dl>
						{#if free !== null && free < size}
							<p class="text-sm text-destructive" role="alert">
								{t("added.vault.importAll.noRoom")}
							</p>
						{/if}
					{/if}
					{#if !chatCacheEnabled()}
						<p class="text-sm text-destructive">
							{t("added.vault.importAll.cacheOff")}
						</p>
					{/if}
					{#if plan.limited > 0}
						<p class="text-sm">
							{t("added.vault.importAll.limited", {
								count: plan.limited,
							})}
						</p>
					{/if}
					{#if plan.unread > 0}
						<p class="text-sm">
							{t("added.vault.importAll.unread", {
								count: plan.unread,
							})}
						</p>
					{/if}
					{#if nothing}
						<Button size="lg" onclick={() => importAll.dismiss()}>
							{t("added.vault.importAll.close")}
						</Button>
					{:else}
						<p class="text-sm text-muted-foreground">
							{t("added.vault.importAll.note")}
						</p>
						<div class="flex flex-col gap-2">
							<Button size="lg" onclick={() => void saveAll()}>
								{t("added.vault.importAll.start")}
							</Button>
							<Button
								size="lg"
								variant="ghost"
								onclick={() => importAll.dismiss()}
							>
								{t("added.vault.importAll.notNow")}
							</Button>
						</div>
					{/if}
				</ResponsiveDialog.Body>
			{/if}
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
