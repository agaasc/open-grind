<script lang="ts">
	import CaretDownIcon from "phosphor-svelte/lib/CaretDownIcon";
	import CloudCheckIcon from "phosphor-svelte/lib/CloudCheckIcon";
	import CloudSlashIcon from "phosphor-svelte/lib/CloudSlashIcon";
	import QrCodeIcon from "phosphor-svelte/lib/QrCodeIcon";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { archive } from "#lib/archive/archive.svelte.ts";
	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { nativeArchive } from "#lib/archive/native.ts";
	import { sharedFolder } from "#lib/archive/sync.svelte.ts";
	import { syncPeriods } from "#lib/archive/sync-period.ts";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { formatClockTime, formatDate } from "#lib/i18n/format.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import { whileWorking } from "#lib/keep-alive/keep-alive.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import QrCode from "./QrCode.svelte";
	import RecoveryCodeDialog from "./RecoveryCodeDialog.svelte";

	const PERIODS: Record<string, PlainMessageKey> = {
		0: "added.archive.sync.period.change",
		15: "added.archive.sync.period.quarter",
		60: "added.archive.sync.period.hour",
		360: "added.archive.sync.period.sixHours",
		1440: "added.archive.sync.period.day",
		null: "added.archive.sync.period.byHand",
	};
	const QR_SHOWN_MS = 2 * 60 * 1000;

	let busy = $state(false);
	let typedCode = $state("");
	let qr = $state<string | null>(null);
	let code = $state<string | null>(null);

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

	onMount(() => void run(() => sharedFolder.load()));

	const choose = () =>
		run(async () => {
			const first = !archive.ready;
			if (!(await sharedFolder.choose())) return;
			await archive.load();
			if (first && !sharedFolder.needsCode)
				code = await nativeArchive.code();
		});

	/** Works with any certificate, because iOS only takes a file from here. */
	const saveCopy = () =>
		run(async () => {
			const first = await whileWorking("added.keepAlive.backup", () =>
				archive.create({ media: true }),
			);
			const newest = archive.backups
				.toSorted((a, b) => b.createdAt - a.createdAt)
				.find(({ own }) => own);
			if (newest !== undefined && (await archive.export(newest)))
				toast.success(t("added.archive.backup.exported"));
			if (first) code = await nativeArchive.code();
		});

	const join = (text: string) =>
		run(async () => {
			await sharedFolder.join(text);
			typedCode = "";
			await archive.load();
			toast.success(t("added.archive.sync.joined"));
		});

	const scan = () =>
		run(async () => {
			const text = await nativeArchive.scan();
			if (text === null) return;
			await sharedFolder.join(text);
			await archive.load();
			toast.success(t("added.archive.sync.joined"));
		});

	// A code left on the screen could be photographed.
	$effect(() => {
		if (qr === null) return;
		const timer = setTimeout(() => (qr = null), QR_SHOWN_MS);
		const hide = () => (qr = null);
		document.addEventListener("visibilitychange", hide);
		return () => {
			clearTimeout(timer);
			document.removeEventListener("visibilitychange", hide);
		};
	});
</script>

<section
	class="flex flex-col gap-4 rounded-2xl border p-5"
	data-slot="shared-folder"
>
	<div class="flex items-center gap-3">
		{#if sharedFolder.folder === null || sharedFolder.failure !== null}
			<CloudSlashIcon class="size-7 text-primary" />
		{:else}
			<CloudCheckIcon class="size-7 text-primary" />
		{/if}
		<h2 class="text-lg font-semibold">{t("added.archive.sync.title")}</h2>
	</div>
	{#if sharedFolder.folder === null && sharedFolder.signedAs !== null}
		<p class="text-sm" data-slot="signed-as">
			{t("added.archive.sync.otherName", {
				name: sharedFolder.signedAs,
			})}
		</p>
		<p class="text-sm text-muted-foreground">
			{t("added.archive.sync.byHand")}
		</p>
		<Button size="lg" disabled={busy} aria-busy={busy} onclick={saveCopy}>
			{#if busy}<Spinner />{/if}
			{t("added.archive.sync.saveCopy")}
		</Button>
	{:else if sharedFolder.folder === null}
		<p class="text-sm text-muted-foreground">
			{t("added.archive.sync.description")}
		</p>
		<Button size="lg" disabled={busy} aria-busy={busy} onclick={choose}>
			{t("added.archive.sync.choose")}
		</Button>
	{:else if sharedFolder.needsCode}
		<p class="text-sm">
			{t("added.archive.sync.needsCode", {
				folder: sharedFolder.folder,
			})}
		</p>
		<Button size="lg" disabled={busy} aria-busy={busy} onclick={scan}>
			<QrCodeIcon weight="bold" />
			{t("added.archive.sync.scan")}
		</Button>
		<form
			class="flex gap-2"
			onsubmit={(event) => {
				event.preventDefault();
				void join(typedCode);
			}}
		>
			<Input
				bind:value={typedCode}
				class="min-w-0 flex-1"
				aria-label={t("added.archive.restore.code")}
				placeholder={t("added.archive.restore.code")}
				autocapitalize="characters"
				autocomplete="off"
				spellcheck={false}
			/>
			<Button
				type="submit"
				variant="secondary"
				disabled={busy || typedCode.trim() === ""}
			>
				{t("added.archive.sync.join")}
			</Button>
		</form>
	{:else}
		<div class="flex flex-col gap-1 text-sm">
			<span class="flex items-center gap-2 font-medium" role="status">
				{#if sharedFolder.running}
					<Spinner />
					{t("added.archive.sync.running")}
				{:else if sharedFolder.failure !== null}
					{describeArchiveError(sharedFolder.failure)}
				{:else if sharedFolder.lastAt !== null}
					{t("added.archive.sync.last", {
						date: `${formatDate({ date: sharedFolder.lastAt, preset: "monthDay" })}, ${formatClockTime(sharedFolder.lastAt)}`,
					})}
				{:else}
					{t("added.archive.sync.notYet")}
				{/if}
			</span>
			<span class="text-muted-foreground">
				{t("added.archive.sync.folder", {
					folder: sharedFolder.folder,
				})}
			</span>
		</div>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button
						{...props}
						size="lg"
						variant="secondary"
						class="justify-between"
						data-slot="sync-period"
					>
						{t("added.archive.sync.period.title")}
						<span class="flex items-center gap-1.5 font-normal">
							{t(PERIODS[String(sharedFolder.period)]!)}
							<CaretDownIcon class="size-4" />
						</span>
					</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end">
				<DropdownMenu.RadioGroup value={String(sharedFolder.period)}>
					{#each syncPeriods as period (period)}
						<DropdownMenu.RadioItem
							value={String(period)}
							onSelect={() => sharedFolder.setPeriod(period)}
						>
							{t(PERIODS[String(period)]!)}
						</DropdownMenu.RadioItem>
					{/each}
				</DropdownMenu.RadioGroup>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		{#if sharedFolder.period !== null}
			<p class="text-sm text-muted-foreground">
				{t("added.archive.sync.period.note")}
			</p>
		{/if}
		{#if privateHistory.open}
			<SwitchField
				title={t("added.archive.sync.media")}
				bind:checked={
					() => sharedFolder.media,
					(media) => sharedFolder.setMedia(media)
				}
			/>
			<p class="text-sm text-muted-foreground">
				{t("added.archive.sync.whileShown")}
			</p>
		{/if}
		<Button
			size="lg"
			disabled={busy || sharedFolder.running}
			onclick={() => void sharedFolder.sync()}
		>
			{t("added.archive.sync.now")}
		</Button>
		<Button
			size="lg"
			variant="secondary"
			disabled={busy}
			onclick={() =>
				run(async () => {
					qr = await nativeArchive.code();
				})}
		>
			<QrCodeIcon weight="bold" />
			{t("added.archive.sync.addDevice")}
		</Button>
		<div class="grid grid-cols-2 gap-2">
			<Button variant="ghost" disabled={busy} onclick={choose}>
				{t("added.archive.sync.change")}
			</Button>
			<Button
				variant="ghost"
				disabled={busy}
				onclick={() => run(() => sharedFolder.stop())}
			>
				{t("added.archive.sync.stop")}
			</Button>
		</div>
	{/if}
</section>

<ResponsiveDialog.Root
	bind:open={() => qr !== null, (open) => !open && (qr = null)}
>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex flex-col gap-4">
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.archive.sync.addDevice")}
				</ResponsiveDialog.Title>
				<ResponsiveDialog.Description>
					{t("added.archive.sync.addDescription")}
				</ResponsiveDialog.Description>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex flex-col gap-4 pb-2"
				drawerClass="px-4"
			>
				{#if qr !== null}
					<QrCode text={qr} label={t("added.archive.sync.qr")} />
				{/if}
				<p class="text-center text-sm text-muted-foreground">
					{t("added.archive.sync.qrWarning")}
				</p>
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>

<RecoveryCodeDialog
	bind:code
	description={t("added.archive.code.description")}
	onsaved={() => undefined}
/>
