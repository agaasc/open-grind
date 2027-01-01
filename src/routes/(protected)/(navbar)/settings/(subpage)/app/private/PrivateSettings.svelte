<script lang="ts">
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import { toast } from "svelte-sonner";

	import ChoiceChips from "#lib/components/private-history/ChoiceChips.svelte";
	import WeeksField from "#lib/components/private-history/WeeksField.svelte";
	import NameListEditor from "#lib/components/private-history/NameListEditor.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import {
		describePrivateError,
		protectionNames,
		remindTimeNames,
	} from "#lib/private-history/describe.ts";
	import {
		lockTimes,
		type PrivateSettings,
		protections,
		remindTimes,
	} from "#lib/private-history/model.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	let {
		showCode = () => undefined,
		part = "all",
	}: {
		showCode?: (code: string) => void;
		/** MyMeets has them on pages of their own. */
		part?: "all" | "reminders" | "lists";
	} = $props();

	type Switch = {
		[Key in keyof PrivateSettings]-?: NonNullable<
			PrivateSettings[Key]
		> extends boolean
			? Key
			: never;
	}[keyof PrivateSettings];
	type Row = {
		key: Switch;
		title: PlainMessageKey;
	};

	const SHOW: Row[] = [
		{ key: "showOnProfiles", title: "added.private.settings.profiles" },
		{ key: "showInGrid", title: "added.private.settings.grid" },
		{ key: "showInChats", title: "added.private.settings.chats" },
	];
	const REMIND: Row[] = [
		{ key: "remind", title: "added.meets.remind.on" },
		{ key: "askIfMet", title: "added.meets.remind.ask" },
	];
	const PRIVACY: Row[] = [
		{
			key: "enhancedSecurity",
			title: "added.private.settings.enhanced",
		},
		{
			key: "confirmOnReturn",
			title: "added.private.settings.confirm",
		},
		{ key: "shakeToHide", title: "added.private.settings.shake" },
		{ key: "coverInSwitcher", title: "added.private.settings.cover" },
		{
			key: "currentBiometricsOnly",
			title: "added.private.settings.newFace",
		},
		{
			key: "allowPasscode",
			title: "added.private.settings.passcode",
		},
	];

	const settings = $derived(privateHistory.settings);

	let editing = $state<"tags" | "places" | "dateTags" | "hiPlaces" | null>(
		null,
	);
	let confirmingErase = $state(false);

	function run(work: Promise<unknown>) {
		work.catch((error: unknown) => {
			console.error(error);
			toast.error(describePrivateError(error));
		});
	}
	const update = (change: Partial<PrivateSettings>) =>
		run(privateHistory.updateSettings(change));

	function changeTags({ group, tags }: { group: string; tags: string[] }) {
		update({
			tagGroups: settings.tagGroups.map((other) =>
				other.name === group ? { ...other, tags } : other,
			),
		});
	}

	function changeGroups(names: string[]) {
		update({
			tagGroups: names.map(
				(name) =>
					settings.tagGroups.find((group) => group.name === name) ?? {
						name,
						tags: [],
					},
			),
		});
	}
</script>

{#snippet switches(rows: Row[])}
	{#each rows as { key, title } (key)}
		<SwitchField
			title={t(title)}
			bind:checked={
				() => settings[key],
				(checked: boolean) => update({ [key]: checked })
			}
		/>
	{/each}
{/snippet}
{#snippet heading(title: string)}
	<h2 class="mt-3 px-1 text-sm text-muted-foreground">{title}</h2>
{/snippet}
{#snippet row({ title, onclick }: { title: string; onclick: () => void })}
	<Button
		variant="outline"
		class="h-auto min-h-14 justify-between rounded-xl px-4"
		{onclick}
	>
		{title}
		<CaretRightIcon />
	</Button>
{/snippet}

{#if part === "all"}
	{@render heading(t("added.meets.lock.title"))}
	<ChoiceChips
		label={t("added.meets.lock.title")}
		options={lockTimes.map((value) => ({
			value,
			name: t(`added.meets.lock.${value}`),
		}))}
		selected={[settings.lockWhen]}
		onToggle={(lockWhen) => update({ lockWhen })}
	/>
	{@render heading(t("added.private.settings.on"))}
	<SwitchField
		title={t("added.private.settings.on")}
		class="border-primary/50"
		bind:checked={
			() => privateHistory.open,
			(on) =>
				on ? run(privateHistory.show()) : void privateHistory.turnOff()
		}
	/>
	{#if privateHistory.open}
		{@render switches(SHOW)}
	{/if}
{/if}
{#if part !== "lists"}
	{#if part === "all"}{@render heading(t("added.meets.remind.title"))}{/if}
	{@render switches(REMIND)}
	{#if settings.remind || settings.askIfMet}
		<section class="flex flex-col gap-3 rounded-xl border p-4">
			{#if settings.remind}
				<h3 class="text-sm font-medium">
					{t("added.meets.remind.before")}
				</h3>
				<ChoiceChips
					label={t("added.meets.remind.before")}
					options={remindTimes.map((value) => ({
						value,
						name: t(remindTimeNames[value]),
					}))}
					selected={[settings.remindBefore]}
					onToggle={(remindBefore) => update({ remindBefore })}
				/>
			{/if}
			<h3 class="text-sm font-medium">{t("added.meets.remind.text")}</h3>
			<ChoiceChips
				label={t("added.meets.remind.text")}
				options={(["name", "own"] as const).map((value) => ({
					value,
					name: t(`added.meets.remind.${value}`),
				}))}
				selected={[settings.remindOwnText ? "own" : "name"]}
				onToggle={(value) =>
					update({
						remindOwnText: value === "own",
						remindText:
							settings.remindText ||
							t("added.meets.remind.start"),
					})}
			/>
			{#if settings.remindOwnText}
				<Input
					value={settings.remindText}
					aria-label={t("added.meets.remind.ownText")}
					maxlength={60}
					autocomplete="off"
					onchange={(event) =>
						update({
							remindText: event.currentTarget.value.trim(),
						})}
				/>
			{/if}
		</section>
	{/if}
	{@render heading(t("added.meets.weeks.title"))}
	<WeeksField />
{/if}
{#if part === "all"}
	{@render heading(t("added.private.settings.privacy"))}
	{@render switches(PRIVACY)}
	{@render row({
		title: t("added.private.settings.code"),
		onclick: () => run(privateHistory.recoveryCode().then(showCode)),
	})}
{/if}
{#if part !== "reminders"}
	{@render heading(t("added.private.settings.newMeetings"))}
	<section class="flex flex-col gap-3 rounded-xl border p-4">
		<h3 class="text-sm font-medium">
			{t("added.private.settings.startProtection")}
		</h3>
		<ChoiceChips
			label={t("added.private.settings.startProtection")}
			options={protections.map((value) => ({
				value,
				name: t(protectionNames[value]),
			}))}
			selected={settings.startProtection === null
				? []
				: [settings.startProtection]}
			onToggle={(value) =>
				update({
					startProtection:
						settings.startProtection === value ? null : value,
				})}
		/>
		<h3 class="text-sm font-medium">
			{t("added.private.settings.startPlace")}
		</h3>
		<ChoiceChips
			label={t("added.private.settings.startPlace")}
			options={settings.places.map((place) => ({
				value: place,
				name: place,
			}))}
			selected={[settings.startPlace]}
			onToggle={(place) =>
				update({
					startPlace: settings.startPlace === place ? "" : place,
				})}
		/>
	</section>
	{#if part === "all"}
		<Button
			variant="outline"
			class="h-auto min-h-14 justify-between rounded-xl px-4"
			href="/settings/into"
		>
			{t("added.meets.into.title")}
			<CaretRightIcon />
		</Button>
	{/if}
	{@render row({
		title: t("added.private.settings.tags"),
		onclick: () => (editing = "tags"),
	})}
	{@render row({
		title: t("added.private.settings.places"),
		onclick: () => (editing = "places"),
	})}
	{@render row({
		title: t("added.private.settings.dateTags"),
		onclick: () => (editing = "dateTags"),
	})}
	{@render row({
		title: t("added.private.settings.hiPlaces"),
		onclick: () => (editing = "hiPlaces"),
	})}
{/if}
{#if part === "all"}
	{@render heading(t("added.private.settings.data"))}
	<p class="px-1 text-sm">
		{t("added.private.settings.counts", {
			meetings: formatInteger(privateHistory.meetingCount),
			people: formatInteger(privateHistory.personCount),
		})}
	</p>
	<Button
		variant="destructive"
		size="lg"
		onclick={() => (confirmingErase = true)}
	>
		{t("added.private.settings.erase")}
	</Button>
{/if}

<ResponsiveDialog.Root
	bind:open={
		() => editing !== null,
		(open: boolean) => {
			if (!open) editing = null;
		}
	}
>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[92dvh] flex-col gap-4"
			dialogProps={{ showCloseButton: true }}
		>
			<ResponsiveDialog.Header drawerClass="p-0">
				<ResponsiveDialog.Title>
					{t(`added.private.settings.${editing ?? "tags"}`)}
				</ResponsiveDialog.Title>
			</ResponsiveDialog.Header>
			<ResponsiveDialog.Body
				class="flex min-h-0 flex-col gap-4 overflow-y-auto pb-6"
				drawerClass="px-4"
				dialogClass="-mx-1 px-1"
			>
				{#if editing !== null && editing !== "tags"}
					{@const list = editing}
					<NameListEditor
						names={settings[list]}
						placeholder={t(
							list === "dateTags"
								? "added.private.settings.addTag"
								: "added.private.settings.addPlace",
						)}
						onChange={(names) => update({ [list]: names })}
					/>
				{:else}
					{#each settings.tagGroups as { name, tags } (name)}
						<h3
							class="text-sm text-muted-foreground"
							translate="no"
						>
							{name}
						</h3>
						<NameListEditor
							names={tags}
							others={settings.tagGroups.flatMap((group) =>
								group.name === name ? [] : group.tags,
							)}
							placeholder={t("added.private.settings.addTag")}
							onChange={(changed) =>
								changeTags({ group: name, tags: changed })}
						/>
					{/each}
					<span role="separator" class="border-t"></span>
					<NameListEditor
						names={settings.tagGroups.map(({ name }) => name)}
						placeholder={t("added.private.settings.addGroup")}
						onChange={changeGroups}
					/>
				{/if}
			</ResponsiveDialog.Body>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>

<AlertDialog.Root bind:open={confirmingErase}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.private.settings.eraseDialog.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.private.settings.eraseDialog.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action
				variant="destructive"
				onclick={() => {
					confirmingErase = false;
					run(privateHistory.erase());
				}}
			>
				{t("common.actions.delete")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
