<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import CloudIcon from "phosphor-svelte/lib/CloudIcon";
	import CloudSlashIcon from "phosphor-svelte/lib/CloudSlashIcon";
	import { toast } from "svelte-sonner";

	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { sharedFolder } from "#lib/archive/sync.svelte.ts";
	import RecoveryCodeDialog from "#lib/components/archive/RecoveryCodeDialog.svelte";
	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { formatRelativeTime } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		setRemindersByMyMeets,
		together,
	} from "#lib/mymeets/together.svelte.ts";
	import { describePrivateError } from "#lib/private-history/describe.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import { getNow } from "#lib/util/now.ts";
	import {
		appLock,
		lockAfter,
		type LockAfter,
	} from "#mymeets/lock.svelte.ts";
	import SettingsBeside from "#mymeets/SettingsBeside.svelte";
	import { settingsTab } from "#mymeets/settings-tab.svelte.ts";
	import TabScreen from "#mymeets/TabScreen.svelte";
	import { wide } from "#mymeets/wide.ts";

	let code = $state<string | null>(null);
	let choosing = $state(false);

	const MINUTE = 60_000;
	const updated = $derived.by(() => {
		if (sharedFolder.running) return t("added.archive.sync.running");
		if (sharedFolder.failure !== null)
			return describeArchiveError(sharedFolder.failure);
		if (sharedFolder.lastAt === null) return t("added.archive.sync.notYet");
		return getNow() - sharedFolder.lastAt < MINUTE
			? t("added.mymeets.settings.justNow")
			: t("added.mymeets.settings.updated", {
					time: formatRelativeTime({
						date: sharedFolder.lastAt,
						baseDate: getNow(),
					}),
				});
	});
	const afterName = (after: LockAfter): string =>
		after === 0
			? t("added.meets.lock.app")
			: after === null
				? t("added.mymeets.settings.lockStart")
				: t(`added.meets.lock.min${after}`);

	const isOpen = (href: string | undefined): boolean =>
		wide.current && settingsTab.open === href;
	/** Beside the list while there is room. */
	function follow(event: MouseEvent, href: string) {
		if (!wide.current) return;
		event.preventDefault();
		settingsTab.open = href;
	}

	function run(work: Promise<unknown>) {
		work.catch((error: unknown) => {
			console.error(error);
			toast.error(describePrivateError(error));
		});
	}
</script>

{#snippet heading(title: string)}
	<h2 class="px-1 pt-2 font-semibold">{title}</h2>
{/snippet}
{#snippet card(
	rows: { name: string; value?: string; href?: string; go?: () => void }[],
)}
	<div
		class="flex shrink-0 flex-col divide-y divide-border rounded-3xl bg-card px-4"
	>
		{#each rows as { name, value, href, go } (name)}
			<svelte:element
				this={href === undefined ? "button" : "a"}
				{...href === undefined ? { type: "button" } : { href }}
				role={href === undefined ? "button" : "link"}
				aria-current={isOpen(href) ? "true" : undefined}
				onclick={href === undefined
					? go
					: (event: MouseEvent) => follow(event, href)}
				tabindex="0"
				class="flex min-h-13 items-center gap-3 text-start aria-[current=true]:text-primary"
			>
				<span class="flex-1 font-medium">{name}</span>
				{#if value}
					<span class="text-end text-sm text-muted-foreground">
						{value}
					</span>
				{/if}
				<CaretRightIcon class="size-4 shrink-0 text-muted-foreground" />
			</svelte:element>
		{/each}
	</div>
{/snippet}

<TabScreen title={t("added.mymeets.tabs.settings")}>
	<div class="px-1 pt-5 text-2xl font-semibold" aria-hidden="true">
		{t("added.mymeets.tabs.settings")}
	</div>
	{@render heading(t("added.mymeets.settings.folder"))}
	<div class="flex shrink-0 flex-col gap-2">
		<a
			href="/settings/app/backup/folder"
			data-slot="folder-state"
			aria-current={isOpen("/settings/app/backup/folder")
				? "true"
				: undefined}
			onclick={(event) => follow(event, "/settings/app/backup/folder")}
			class="flex min-h-18 items-center gap-3 rounded-3xl bg-card px-4 aria-[current=true]:text-primary"
		>
			<span
				class="grid size-11 shrink-0 place-items-center rounded-full bg-background text-primary"
			>
				{#if sharedFolder.folder === null || sharedFolder.failure !== null}
					<CloudSlashIcon class="size-5.5" />
				{:else}
					<CloudIcon class="size-5.5" />
				{/if}
			</span>
			<span class="flex min-w-0 flex-1 flex-col">
				<span class="font-semibold">
					{t(
						sharedFolder.folder === null
							? "added.mymeets.settings.off"
							: "added.mymeets.settings.on",
					)}
				</span>
				{#if sharedFolder.folder !== null}
					<span class="text-sm text-muted-foreground">{updated}</span>
				{/if}
			</span>
			<CaretRightIcon class="size-4 text-muted-foreground" />
		</a>
		{@render card([
			{
				name: t("added.private.settings.code"),
				go: () =>
					run(
						privateHistory
							.recoveryCode()
							.then((shown) => (code = shown)),
					),
			},
		])}
	</div>
	{@render heading(t("added.meets.remind.title"))}
	<div class="flex shrink-0 flex-col gap-2">
		<SwitchField
			title={t("added.mymeets.settings.byMyMeets")}
			bind:checked={
				() => together().reminders.byMyMeets,
				(on) => run(setRemindersByMyMeets(on))
			}
		/>
		{@render card([
			{ name: t("added.meets.tab"), href: "/settings/reminders" },
			{ name: t("added.health.tab"), href: "/settings/health" },
		])}
	</div>
	{@render heading(t("added.mymeets.settings.lock"))}
	{@render card([
		{
			name: t("added.mymeets.settings.lockAgain"),
			value: afterName(appLock.after),
			go: () => (choosing = true),
		},
	])}
	{@render heading(t("added.meets.tab"))}
	{@render card([
		{ name: t("added.meets.into.title"), href: "/settings/into" },
		{
			name: t("added.mymeets.settings.tags"),
			href: "/settings/app/private",
		},
	])}
	{@render heading(t("added.archive.title"))}
	{@render card([
		{
			name: t("added.mymeets.export.title"),
			href: "/settings/app/backup/export",
		},
		{
			name: t("added.archive.backup.import"),
			href: "/settings/app/backup",
		},
	])}
	<Button variant="secondary" size="lg" onclick={() => appLock.lock()}>
		{t("added.mymeets.settings.lockNow")}
	</Button>
	{#snippet side()}<SettingsBeside />{/snippet}
</TabScreen>

<ResponsiveDialog.Root bind:open={choosing}>
	{#snippet children()}
		<ResponsiveDialog.Content class="flex flex-col gap-4">
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t("added.mymeets.settings.lockAgain")}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body class="pb-2" drawerClass="px-4">
				<ChoiceChips
					label={t("added.mymeets.settings.lockAgain")}
					options={lockAfter.map((value) => ({
						value: String(value),
						name: afterName(value),
					}))}
					selected={[String(appLock.after)]}
					onToggle={(value) => {
						appLock.setAfter(
							lockAfter.find((one) => String(one) === value) ?? 0,
						);
						choosing = false;
					}}
				/>
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
<RecoveryCodeDialog
	bind:code
	description={t("added.private.code.description")}
	onsaved={() =>
		void privateHistory
			.updateSettings({ codeSavedAt: Date.now() })
			.catch((error: unknown) => console.error(error))}
/>
