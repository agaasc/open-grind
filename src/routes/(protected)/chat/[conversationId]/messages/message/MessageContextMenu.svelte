<script lang="ts">
	import ArrowBendUpLeftIcon from "phosphor-svelte/lib/ArrowBendUpLeftIcon";
	import ArrowClockwiseIcon from "phosphor-svelte/lib/ArrowClockwiseIcon";
	import ArrowUUpLeftIcon from "phosphor-svelte/lib/ArrowUUpLeftIcon";
	import CopyIcon from "phosphor-svelte/lib/CopyIcon";
	import EyeIcon from "phosphor-svelte/lib/EyeIcon";
	import EyeSlashIcon from "phosphor-svelte/lib/EyeSlashIcon";
	import FlagIcon from "phosphor-svelte/lib/FlagIcon";
	import TrashIcon from "phosphor-svelte/lib/TrashIcon";
	import DownloadSimpleIcon from "phosphor-svelte/lib/DownloadSimpleIcon";
	import IdentificationCardIcon from "phosphor-svelte/lib/IdentificationCardIcon";
	import ImagesIcon from "phosphor-svelte/lib/ImagesIcon";
	import VaultIcon from "phosphor-svelte/lib/VaultIcon";
	import WarningCircleIcon from "phosphor-svelte/lib/WarningCircleIcon";
	import type { ComponentProps } from "svelte";

	import { copyToClipboard } from "#lib/api/error-copy.ts";
	import fireEmoji from "#lib/assets/emojis/fire/32px.png";
	import ContextMenu from "#lib/components/shared/ContextMenu.svelte";
	import ContextMenuPanel from "#lib/components/shared/ContextMenuPanel.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { SaveWay } from "#lib/vault/saving.ts";
	import Rich from "#lib/i18n/Rich.svelte";
	import { screenReaderRunning } from "#lib/platform/screen-reader.svelte.ts";

	let {
		textContent,
		reactionAvailable,
		openedByKeyboard = false,
		onDelete,
		onUnsend,
		onStopSharing,
		onLeaveAlbum,
		onSaveAll,
		onAddDetails,
		onShareAgain,
		onSave,
		vaultHref,
		vaultCanGrow = false,
		onRemoveFromVault,
		onRetry,
		onCopyError,
		onReply,
		onReport,
		onReact,
		...props
	}: ComponentProps<typeof ContextMenu> & {
		textContent?: string;
		reactionAvailable?: boolean;
		openedByKeyboard?: boolean;
		onDelete?: () => void;
		onUnsend?: () => void;
		onStopSharing?: () => void;
		onLeaveAlbum?: () => void;
		onSaveAll?: () => void;
		/** For what he says about himself. */
		onAddDetails?: () => void;
		onShareAgain?: () => void;
		onSave?: (way: SaveWay) => void;
		/** Set once it is in the vault. */
		vaultHref?: string;
		/** An album, which may have more by now than the vault has. */
		vaultCanGrow?: boolean;
		onRemoveFromVault?: () => void;
		onRetry?: () => void;
		onCopyError?: () => void;
		onReply?: () => void;
		onReport?: () => void;
		onReact?: (reactionId: number) => void;
	} = $props();

	// A screen reader keeps the double tap that reacts for itself.
	const doubleTapTaken = $derived(openedByKeyboard || screenReaderRunning());
</script>

<ContextMenu {...props}>
	{#snippet header()}
		{#if reactionAvailable}
			<span
				class={[
					"-mx-1.5 mt-1 mb-2 block text-center text-balance text-foreground/50 contain-inline-size text-shadow-sm",
					{
						hidden: doubleTapTaken,
						"can-hover:hidden": !doubleTapTaken,
					},
				]}
			>
				<Rich key="chat.message.contextMenu.doubleTapToReact">
					{#snippet fireIcon(text)}<img
							src={fireEmoji}
							alt={text}
							width="16"
							height="16"
							class="inline align-middle"
							draggable="false"
						/>{/snippet}
				</Rich>
			</span>
		{/if}
	{/snippet}
	<ContextMenuPanel label={t("chat.message.a11y.actions")}>
		{#snippet leading()}
			{#if reactionAvailable}
				<Button
					variant="ghost"
					size="icon-lg"
					role="menuitem"
					aria-label={t(
						"chat.message.contextMenu.a11y.reactWithFire",
					)}
					class={[
						"mt-1 mb-2 self-start rounded-full bg-black/80",
						{ "hidden can-hover:inline-flex": !doubleTapTaken },
					]}
					onclick={() => {
						onReact?.(1);
						props.onClose();
					}}
				>
					<img
						src={fireEmoji}
						alt=""
						width="20"
						height="20"
						draggable="false"
					/>
				</Button>
			{/if}
		{/snippet}
		{#if onReply}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					onReply();
					props.onClose();
				}}
			>
				<ArrowBendUpLeftIcon />
				{t("chat.message.contextMenu.reply")}
			</Button>
		{/if}
		{#if textContent !== undefined}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					void copyToClipboard({
						text: textContent,
						copiedMessage: t("chat.message.contextMenu.copied"),
					}).then(() => props.onClose());
				}}
			>
				<CopyIcon />
				{t("chat.message.contextMenu.copy")}
			</Button>
		{/if}
		{#if onRetry}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					onRetry();
					props.onClose();
				}}
			>
				<ArrowClockwiseIcon />
				{t("common.actions.retry")}
			</Button>
		{/if}
		{#if onCopyError}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					props.onClose();
					onCopyError();
				}}
			>
				<WarningCircleIcon />
				{t("common.actions.copyError")}
			</Button>
		{/if}
		{#if onStopSharing}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					onStopSharing();
					props.onClose();
				}}
			>
				<EyeSlashIcon />
				{t("added.albumAccess.stop")}
			</Button>
		{/if}
		{#if onLeaveAlbum}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					onLeaveAlbum();
					props.onClose();
				}}
			>
				<EyeSlashIcon />
				{t("added.vault.save.removeAlbum")}
			</Button>
		{/if}
		{#if onShareAgain}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					onShareAgain();
					props.onClose();
				}}
			>
				<EyeIcon />
				{t("added.albumAccess.again")}
			</Button>
		{/if}
		{#if onSave}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					onSave("photos");
					props.onClose();
				}}
			>
				<DownloadSimpleIcon />
				{t("added.vault.toPhotos")}
			</Button>
			{#if vaultHref === undefined}
				<Button
					variant="ghost"
					role="menuitem"
					onclick={() => {
						onSave("vault");
						props.onClose();
					}}
				>
					<VaultIcon />
					{t("added.vault.save.action")}
				</Button>
			{:else}
				<Button variant="ghost" role="menuitem" href={vaultHref}>
					<VaultIcon weight="fill" />
					{t("added.vault.save.view")}
				</Button>
				{#if vaultCanGrow}
					<Button
						variant="ghost"
						role="menuitem"
						onclick={() => {
							onSave("vault");
							props.onClose();
						}}
					>
						<VaultIcon />
						{t("added.vault.save.addNew")}
					</Button>
				{/if}
				<Button
					variant="ghost"
					role="menuitem"
					onclick={() => {
						onRemoveFromVault?.();
						props.onClose();
					}}
				>
					<VaultIcon />
					{t("added.vault.save.remove")}
				</Button>
			{/if}
		{/if}
		{#if onSaveAll}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					props.onClose();
					onSaveAll();
				}}
			>
				<ImagesIcon />
				{t("added.vault.fromChats.titleOne")}
			</Button>
		{/if}
		{#if onAddDetails}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					props.onClose();
					onAddDetails();
				}}
			>
				<IdentificationCardIcon />
				{t("added.details.fromChat")}
			</Button>
		{/if}
		{#if onDelete}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					onDelete();
					props.onClose();
				}}
			>
				<TrashIcon />
				{t("chat.message.contextMenu.deleteForMe")}
			</Button>
		{/if}
		{#if onUnsend}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					onUnsend();
					props.onClose();
				}}
			>
				<ArrowUUpLeftIcon />
				{t("chat.message.contextMenu.unsend")}
			</Button>
		{/if}
		{#if onReport}
			<Button
				variant="ghost"
				role="menuitem"
				onclick={() => {
					props.onClose();
					onReport();
				}}
			>
				<FlagIcon />
				{t("chat.message.contextMenu.report")}
			</Button>
		{/if}
	</ContextMenuPanel>
</ContextMenu>
