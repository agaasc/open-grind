<script lang="ts">
	import { goto } from "$app/navigation";
	import ArchiveIcon from "phosphor-svelte/lib/ArchiveIcon";
	import DotsThreeIcon from "phosphor-svelte/lib/DotsThreeIcon";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { archive } from "#lib/archive/archive.svelte.ts";
	import { preferencesSnapshot } from "#lib/app-data/preferences.svelte.ts";
	import { type BackupPart, chosenParts } from "#lib/archive/parts.ts";
	import { describeArchiveError } from "#lib/archive/describe.ts";
	import {
		INCOMING_PAGES,
		incomingFile,
	} from "#lib/archive/incoming.svelte.ts";
	import {
		type Backup,
		type Incoming,
		nativeArchive,
	} from "#lib/archive/native.ts";
	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import {
		formatClockTime,
		formatDate,
		formatInteger,
	} from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { whileWorking } from "#lib/keep-alive/keep-alive.svelte.ts";
	import { isMyMeets } from "#lib/mymeets/here.ts";
	import { PrivateHistoryError } from "#lib/private-history/store.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import BackupParts from "./BackupParts.svelte";
	import CodeField from "./CodeField.svelte";
	import RecoveryCodeDialog from "./RecoveryCodeDialog.svelte";

	let busy = $state(false);
	let sizes = $state.raw<Record<BackupPart, number> | null>(null);
	const total = $derived(
		[...chosenParts(preferencesSnapshot().backupLeavesOut)]
			.map((part) => sizes?.[part] ?? 0)
			.reduce((sum, size) => sum + size, 0),
	);
	let media = $state(true);
	let code = $state<string | null>(null);
	let restoring = $state.raw<Backup | null>(null);
	let deleting = $state.raw<Backup | null>(null);
	let typedCode = $state("");

	async function run(work: () => Promise<void>) {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			console.error(error);
			toast.error(describeArchiveError(error));
		} finally {
			busy = false;
		}
	}

	onMount(
		() =>
			void run(async () => {
				await archive.load();
				void measure();
				const file = incomingFile.take("backup");
				if (file !== null) await receive(file);
			}),
	);

	/** Only for the list, so a backup can be made without it. */
	async function measure() {
		try {
			sizes = await archive.sizes();
		} catch (error) {
			console.error(error);
		}
	}

	async function receive({ id }: Incoming) {
		await archive.load();
		const backup = archive.backups.find((one) => one.id === id);
		if (backup) askToRestore(backup);
	}

	const dateOf = ({ createdAt }: Backup) =>
		`${formatDate({ date: createdAt, preset: "dayMonthYear" })}, ${formatClockTime(createdAt)}`;

	const create = () =>
		run(async () => {
			const first = await whileWorking("added.keepAlive.backup", () =>
				archive.create({ media }),
			);
			const [newest] = archive.backups;
			toast.success(t("added.archive.backup.created"), {
				duration: 12_000,
				...(newest && {
					action: {
						label: t("added.archive.backup.export"),
						onClick: () => saveCopy(newest),
					},
				}),
			});
			if (first) code = await nativeArchive.code();
		});

	/** Outside the app, where deleting the app does not reach it. */
	const saveCopy = (backup: Backup) =>
		void run(async () => {
			if (await archive.export(backup))
				toast.success(t("added.archive.backup.exported"));
		});

	function askToRestore(backup: Backup) {
		typedCode = "";
		restoring = backup;
	}

	const restore = () =>
		run(async () => {
			const backup = restoring;
			if (backup === null) return;
			const { chats, chatMedia, missing } = await whileWorking(
				"added.keepAlive.restore",
				() =>
					archive.restore({
						id: backup.id,
						code: backup.own ? null : typedCode,
					}),
			);
			restoring = null;
			toast.success(t("added.archive.restore.done"), {
				...(chats > 0 && {
					duration: 15_000,
					description: t("added.archive.restore.brought", {
						chats: formatInteger(chats),
						files: formatInteger(chatMedia),
					}),
				}),
			});
			if (missing > 0)
				toast.error(
					t("added.archive.restore.missing", { count: missing }),
					{ duration: 15_000 },
				);
			void measure();
		});
</script>

<section class="flex flex-col gap-4 rounded-2xl border p-5">
	<div class="flex items-center gap-3">
		<ArchiveIcon class="size-7 text-primary" />
		<h2 class="text-lg font-semibold">
			{t("added.archive.backup.title")}
		</h2>
	</div>
	{#if !isMyMeets}
		<p class="text-sm text-muted-foreground">
			{t("added.archive.backup.description")}
		</p>
		<BackupParts {sizes} disabled={busy} />
		<!-- While it is hidden nothing may hint at it, and all is included. -->
		{#if privateHistory.open}
			<SwitchField
				title={t("added.archive.backup.media")}
				bind:checked={media}
			/>
		{/if}
		<Button size="lg" aria-busy={busy} disabled={busy} onclick={create}>
			{#if busy}<Spinner />{/if}
			{sizes === null
				? t("added.archive.backup.create")
				: t("added.archive.parts.create", {
						size: describeCacheSize(total),
					})}
		</Button>
	{/if}
	<Button
		size="lg"
		variant="secondary"
		disabled={busy}
		onclick={() =>
			run(async () => {
				const file = await nativeArchive.importFile();
				if (file === null) return;
				if (file.kind === "backup") {
					await receive(file);
					return;
				}
				if (isMyMeets && file.kind !== "hookbook")
					throw new PrivateHistoryError("notArchive");
				incomingFile.current = file;
				await goto(INCOMING_PAGES[file.kind]);
			})}
	>
		{t("added.archive.backup.import")}
	</Button>
	<p class="text-sm text-muted-foreground">
		{t("added.archive.backup.importHint")}
		{#if privateHistory.open}
			{t("added.archive.backup.importHookbook")}
		{/if}
	</p>
	{#if archive.ready}
		<Button
			variant="ghost"
			disabled={busy}
			onclick={() =>
				run(async () => {
					code = await nativeArchive.code();
				})}
		>
			{t("added.archive.backup.showCode")}
		</Button>
	{/if}
</section>

<section class="flex flex-col gap-2" data-slot="backups">
	<h2 class="px-1 text-sm font-medium text-muted-foreground">
		{t("added.archive.backup.available")}
	</h2>
	{#if archive.backups.length > 0}
		<p class="px-1 text-sm text-muted-foreground">
			{t("added.archive.backup.where")}
		</p>
	{/if}
	{#each archive.backups as backup (backup.id)}
		<div
			class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border p-4"
		>
			<div class="flex min-w-0 flex-1 basis-3/5 flex-col">
				<span class="font-medium">{dateOf(backup)}</span>
				<span class="text-sm text-muted-foreground">
					{t(
						backup.own
							? "added.archive.backup.size"
							: "added.archive.backup.otherDevice",
						{ size: describeCacheSize(backup.size) },
					)}
				</span>
			</div>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="ghost"
							size="icon-lg"
							aria-label={t("added.archive.backup.actions", {
								date: dateOf(backup),
							})}
						>
							<DotsThreeIcon weight="bold" class="size-5" />
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end">
					<DropdownMenu.Item
						variant="destructive"
						onSelect={() => (deleting = backup)}
					>
						{t("added.archive.backup.delete")}
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
			<div class="flex basis-full gap-2">
				<Button
					class="flex-1"
					disabled={busy}
					onclick={() => saveCopy(backup)}
				>
					{t("added.archive.backup.export")}
				</Button>
				<Button
					class="flex-1"
					variant="secondary"
					disabled={busy}
					onclick={() => askToRestore(backup)}
				>
					{t("added.archive.backup.restore")}
				</Button>
			</div>
		</div>
	{:else}
		<p class="px-1 text-sm">{t("added.archive.backup.none")}</p>
	{/each}
</section>

<RecoveryCodeDialog
	bind:code
	description={t("added.archive.code.description")}
	onsaved={() => undefined}
/>

<AlertDialog.Root
	bind:open={() => restoring !== null, (open) => !open && (restoring = null)}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.archive.restore.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{#if restoring}
					{t("added.archive.restore.description", {
						date: dateOf(restoring),
					})}
					{#if !restoring.own}
						{t("added.archive.restore.codeNeeded")}
					{/if}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#if restoring && !restoring.own}
			<CodeField bind:value={typedCode} disabled={busy} />
		{/if}
		<AlertDialog.Footer>
			<AlertDialog.Cancel disabled={busy}>
				{t("common.actions.cancel")}
			</AlertDialog.Cancel>
			<Button
				aria-busy={busy}
				disabled={busy ||
					(restoring?.own === false && typedCode.trim() === "")}
				onclick={restore}
			>
				{t("added.archive.backup.restore")}
			</Button>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>

<AlertDialog.Root
	bind:open={() => deleting !== null, (open) => !open && (deleting = null)}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.archive.deleteDialog.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{#if deleting}
					{t("added.archive.deleteDialog.description", {
						date: dateOf(deleting),
					})}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action
				variant="destructive"
				onclick={() => {
					const id = deleting?.id;
					deleting = null;
					if (id !== undefined) void run(() => archive.remove(id));
				}}
			>
				{t("common.actions.delete")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
