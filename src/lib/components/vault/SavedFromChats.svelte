<script lang="ts">
	import ImageIcon from "phosphor-svelte/lib/ImageIcon";
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";
	import LockIcon from "phosphor-svelte/lib/LockIcon";
	import VideoCameraIcon from "phosphor-svelte/lib/VideoCameraIcon";
	import WarningCircleIcon from "phosphor-svelte/lib/WarningCircleIcon";
	import { toast } from "svelte-sonner";
	import { goto } from "$app/navigation";
	import { page } from "$app/state";

	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { KINDS } from "#lib/vault/chat-saver.svelte.ts";
	import { chatSaver, importAll } from "#lib/vault/save-from-chats.svelte.ts";

	const rows = $derived.by(() => {
		const { result } = chatSaver;
		if (result === null) return [];
		return [
			{ key: "photos", icon: ImageIcon, count: result.photos },
			{ key: "videos", icon: VideoCameraIcon, count: result.videos },
			{ key: "albums", icon: ImagesIcon, count: result.albums },
			...[
				{
					key: "limited" as const,
					icon: LockIcon,
					count: result.limited,
				},
				{
					key: "failed" as const,
					icon: WarningCircleIcon,
					count: result.failed,
				},
				{
					key: "unread" as const,
					icon: WarningCircleIcon,
					count: result.unread,
				},
			].filter(({ count }) => count > 0),
		] as const;
	});
	const nothing = $derived(
		rows.slice(0, KINDS.length).every(({ count }) => count === 0),
	);
	const TOAST = "saving-from-chats";
	/** The vault shows how far it is by itself. */
	const elsewhere = $derived(
		!page.url.pathname.startsWith("/settings/vault"),
	);

	$effect(() => {
		const { running, at, total, saved } = chatSaver;
		if (!running || at === 0 || !elsewhere) {
			toast.dismiss(TOAST);
			return;
		}
		toast.loading(t("added.vault.fromChats.saving"), {
			...{ id: TOAST, duration: Infinity },
			description: t("added.vault.fromChats.running", {
				at: formatInteger(at),
				total: formatInteger(total),
				saved: formatInteger(saved),
			}),
			action: {
				label: t("added.vault.fromChats.stop"),
				onClick: () => chatSaver.stop(),
			},
		});
	});

	const IMPORT_TOAST = "importing-everything";
	const importing = $derived.by(() => {
		const { phase } = importAll;
		switch (phase.name) {
			case "idle":
				return null;
			case "counting":
				return {
					title: t("added.vault.importAll.counting"),
					description: t("added.vault.importAll.countingAt", {
						at: formatInteger(phase.at),
						total: formatInteger(phase.total),
					}),
				};
			case "ready":
				return { title: t("added.vault.importAll.ready"), ready: true };
			case "saving": {
				const total = phase.plan.photos + phase.plan.videos;
				return {
					title: t("added.vault.importAll.saving", {
						done: formatInteger(Math.min(importAll.done, total)),
						total: formatInteger(total),
					}),
				};
			}
		}
	});

	$effect(() => {
		if (importing === null || !elsewhere) {
			toast.dismiss(IMPORT_TOAST);
			return;
		}
		const { title, description, ready = false } = importing;
		const show = ready ? toast.info : toast.loading;
		show(title, {
			...{ id: IMPORT_TOAST, duration: Infinity, description },
			action: ready
				? {
						label: t("added.vault.importAll.open"),
						onClick: () => void goto("/settings/vault"),
					}
				: {
						label: t("added.vault.importAll.stop"),
						onClick: () => importAll.stop(),
					},
		});
	});

	const close = () => (chatSaver.result = null);
</script>

<ResponsiveDialog.Root
	bind:open={
		() => chatSaver.result !== null,
		(next) => {
			if (!next) close();
		}
	}
>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex flex-col gap-4">
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t(
						chatSaver.result?.stopped
							? "added.vault.fromChats.stopped"
							: nothing
								? "added.vault.fromChats.nothing"
								: "added.vault.fromChats.done",
					)}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex flex-col gap-4 pb-4"
				drawerClass="px-4"
				data-slot="saved-from-chats"
			>
				<ul class="flex flex-col">
					{#each rows as { key, icon: Icon, count } (key)}
						<li
							class="flex min-h-13 items-center gap-3.5 border-b text-base"
						>
							<Icon
								weight="bold"
								class="size-6 shrink-0 text-primary"
							/>
							<span class="flex-1">
								{t(`added.vault.fromChats.result.${key}`)}
							</span>
							<span class="font-semibold">
								{formatInteger(count)}
							</span>
						</li>
					{/each}
				</ul>
				<Button size="lg" onclick={close}>
					{t("added.vault.fromChats.close")}
				</Button>
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
