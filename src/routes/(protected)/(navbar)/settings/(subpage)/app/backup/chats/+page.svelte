<script lang="ts">
	import DotsThreeIcon from "phosphor-svelte/lib/DotsThreeIcon";
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import {
		type OtherAccount,
		otherAccounts,
	} from "#lib/accounts/accounts.ts";
	import { getProfile } from "#lib/api/users/profiles.ts";
	import { fileDate } from "#lib/archive/archive.svelte.ts";
	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { incomingFile } from "#lib/archive/incoming.svelte.ts";
	import { type Incoming, nativeArchive } from "#lib/archive/native.ts";
	import { describeCacheSize } from "#lib/chat-cache/describe.ts";
	import CodeField from "#lib/components/archive/CodeField.svelte";
	import RecoveryCodeDialog from "#lib/components/archive/RecoveryCodeDialog.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { t } from "#lib/i18n/index.ts";
	import { whileWorking } from "#lib/keep-alive/keep-alive.svelte.ts";
	import {
		type OldAccount,
		oldChats,
	} from "#lib/old-chats/old-chats.svelte.ts";
	import { PrivateHistoryError } from "#lib/private-history/store.ts";

	const { data }: import("./$types").PageProps = $props();

	let busy = $state(false);
	let media = $state(true);
	let here = $state.raw<OtherAccount[]>([]);
	let code = $state<string | null>(null);
	let opening = $state.raw<Incoming | null>(null);
	let typedCode = $state("");
	let deleting = $state.raw<OldAccount | null>(null);

	const nameOf = ({ id, name }: { id: number; name: string | null }) =>
		name || t("added.oldChats.unnamed", { id: String(id) });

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
				const file = incomingFile.take("chats");
				if (file !== null) opening = file;
				here = await otherAccounts().catch(() => []);
				await oldChats.load();
			}),
	);

	const copy = ({ profileId, name }: OtherAccount) =>
		run(async () => {
			const count = await whileWorking(
				"added.keepAlive.importChats",
				() =>
					oldChats.take({
						account: profileId,
						name: name ?? "",
						media,
					}),
			);
			if (count === 0) toast.info(t("added.oldChats.here.none"));
			else toast.success(t("added.oldChats.here.copied", { count }));
		});

	const save = (from: { id: number; name: string; old: boolean }) =>
		run(async () => {
			const { ready } = await nativeArchive.state();
			const saved = await whileWorking(
				"added.keepAlive.exportChats",
				() =>
					nativeArchive.exportChats({
						account: from.id,
						owner: from.name,
						old: from.old,
						media,
						name: `Open Grind chats ${fileDate(Date.now())}.ogchats`,
					}),
			);
			if (!saved) return;
			toast.success(t("added.oldChats.file.saved"));
			if (!ready) code = await nativeArchive.code();
		});

	const saveOurs = async () => {
		const name = await getProfile(data.ourProfileId)
			.then(({ displayName }) => displayName ?? "")
			.catch(() => "");
		await save({ id: data.ourProfileId, name, old: false });
	};

	const choose = () =>
		run(async () => {
			const file = await nativeArchive.importFile();
			if (file === null) return;
			if (file.kind !== "chats")
				throw new PrivateHistoryError("notArchive");
			typedCode = "";
			opening = file;
		});

	const take = () =>
		run(async () => {
			const file = opening;
			if (file === null) return;
			const count = await whileWorking(
				"added.keepAlive.importChats",
				() =>
					nativeArchive.importChats({
						id: file.id,
						code: file.own ? null : typedCode,
					}),
			);
			opening = null;
			await oldChats.reload();
			toast.success(t("added.oldChats.file.imported", { count }));
		});
</script>

<p class="px-1 text-sm text-muted-foreground">{t("added.oldChats.intro")}</p>

{#if oldChats.accounts.length > 0}
	<section class="flex flex-col gap-2" data-slot="old-accounts">
		<h2 class="px-1 text-sm font-medium">{t("added.oldChats.kept")}</h2>
		{#each oldChats.accounts as account (account.id)}
			<div class="flex items-center rounded-2xl border">
				<a
					href="/settings/app/backup/chats/{account.id}"
					class="flex min-w-0 flex-1 flex-col gap-0.5 p-4"
				>
					<span class="truncate font-medium" translate="no">
						{nameOf(account)}
					</span>
					<span class="text-sm text-muted-foreground">
						{t("added.oldChats.about", {
							chats: t("added.oldChats.count", {
								count: account.chats.length,
							}),
							size: describeCacheSize(account.size),
						})}
					</span>
				</a>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button
								{...props}
								variant="ghost"
								size="icon-lg"
								class="me-2"
								disabled={busy}
								aria-label={t("added.oldChats.actions", {
									name: nameOf(account),
								})}
							>
								<DotsThreeIcon weight="bold" class="size-6" />
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end">
						<DropdownMenu.Item
							onSelect={() =>
								void save({
									id: account.id,
									name: account.name,
									old: true,
								})}
						>
							{t("added.oldChats.export")}
						</DropdownMenu.Item>
						<DropdownMenu.Item
							variant="destructive"
							onSelect={() => (deleting = account)}
						>
							{t("added.oldChats.delete")}
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</div>
		{/each}
	</section>
{/if}

<SwitchField
	title={t("added.oldChats.media")}
	description={t("added.oldChats.mediaHint")}
	bind:checked={media}
/>

<section class="flex flex-col gap-4 rounded-2xl border p-5">
	<div class="flex flex-col gap-1">
		<h2 class="text-lg font-semibold">{t("added.oldChats.here.title")}</h2>
		<p class="text-sm text-muted-foreground">
			{here.length === 0
				? t("added.oldChats.here.noAccounts")
				: t("added.oldChats.here.description")}
		</p>
	</div>
	{#each here as account (account.profileId)}
		<div class="flex items-center justify-between gap-3">
			<span class="min-w-0 truncate font-medium" translate="no">
				{nameOf({ id: account.profileId, name: account.name })}
			</span>
			<Button
				variant="secondary"
				disabled={busy}
				onclick={() => copy(account)}
			>
				{t("added.oldChats.here.copy")}
			</Button>
		</div>
	{/each}
</section>

<section class="flex flex-col gap-4 rounded-2xl border p-5">
	<div class="flex flex-col gap-1">
		<h2 class="text-lg font-semibold">{t("added.oldChats.file.title")}</h2>
		<p class="text-sm text-muted-foreground">
			{t("added.oldChats.file.description")}
		</p>
	</div>
	<Button size="lg" disabled={busy} aria-busy={busy} onclick={saveOurs}>
		{#if busy}<Spinner />{/if}
		{t("added.oldChats.file.save")}
	</Button>
	<Button size="lg" variant="secondary" disabled={busy} onclick={choose}>
		{t("added.oldChats.file.import")}
	</Button>
</section>

<RecoveryCodeDialog
	bind:code
	description={t("added.archive.code.description")}
	onsaved={() => undefined}
/>

<AlertDialog.Root
	bind:open={() => opening !== null, (shown) => !shown && (opening = null)}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.oldChats.file.question")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.oldChats.file.explain")}
				{#if opening?.own === false}
					{t("added.favorites.codeNeeded")}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#if opening?.own === false}
			<CodeField bind:value={typedCode} disabled={busy} />
		{/if}
		<AlertDialog.Footer>
			<AlertDialog.Cancel disabled={busy}>
				{t("common.actions.cancel")}
			</AlertDialog.Cancel>
			<Button
				disabled={busy ||
					(opening?.own === false && typedCode.trim() === "")}
				onclick={take}
			>
				{#if busy}<Spinner />{/if}
				{t("added.oldChats.file.start")}
			</Button>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>

<AlertDialog.Root
	bind:open={() => deleting !== null, (shown) => !shown && (deleting = null)}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.oldChats.deleteDialog.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.oldChats.deleteDialog.description", {
					name: deleting === null ? "" : nameOf(deleting),
				})}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>
				{t("common.actions.cancel")}
			</AlertDialog.Cancel>
			<AlertDialog.Action
				variant="destructive"
				onclick={() => {
					const account = deleting;
					deleting = null;
					if (account !== null)
						void run(() => oldChats.forget(account.id));
				}}
			>
				{t("common.actions.delete")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
