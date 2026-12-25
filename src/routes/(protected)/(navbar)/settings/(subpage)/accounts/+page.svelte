<script lang="ts">
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import TrashIcon from "phosphor-svelte/lib/TrashIcon";
	import { onMount } from "svelte";

	import {
		addAccount,
		guardSwitching,
		MOST_ACCOUNTS,
		type OtherAccount,
		otherAccounts,
		removeAccount,
		switchAccount,
		wasCancelled,
	} from "#lib/accounts/accounts.ts";
	import AccountRow from "#lib/accounts/AccountRow.svelte";
	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { getProfile } from "#lib/api/users/profiles.ts";
	import {
		preferencesSnapshot,
		setPreferences,
	} from "#lib/app-data/preferences.svelte.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Skeleton } from "#lib/components/ui/skeleton/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { currentPlatform } from "#lib/platform/os.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";

	const { data }: import("./$types").PageProps = $props();

	let others = $state.raw<OtherAccount[] | null>(null);
	let busy = $state(false);
	let switchingTo = $state<number | null>(null);
	let adding = $state(false);
	let removing = $state.raw<OtherAccount | null>(null);

	const profile = $derived(getProfile(data.ourProfileId));
	const nameOf = ({ name, profileId }: OtherAccount) =>
		name ?? t("added.accounts.unnamed", { id: String(profileId) });

	async function load() {
		try {
			others = await otherAccounts();
		} catch (error) {
			console.error(error);
			others = [];
			showErrorToast({ label: t("added.accounts.listFailed"), error });
		}
	}

	onMount(() => void load());

	async function run(work: () => Promise<void>, failure: string) {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			if (!wasCancelled(error)) {
				console.error(error);
				showErrorToast({ label: failure, error });
			}
			void load();
		} finally {
			busy = false;
			switchingTo = null;
		}
	}

	function switchTo(profileId: number) {
		switchingTo = profileId;
		void run(
			() => switchAccount({ to: profileId, current: data.ourProfileId }),
			t("added.accounts.failed"),
		);
	}

	const setGuard = (enabled: boolean) =>
		run(async () => {
			await guardSwitching(enabled);
			await setPreferences({ confirmAccountSwitch: enabled });
		}, t("settings.setting.errors.saveFailed"));
</script>

{#await profile}
	<Skeleton class="h-20 w-full rounded-2xl" />
{:then { displayName, medias }}
	<AccountRow
		profileId={data.ourProfileId}
		name={displayName}
		photo={medias[0]?.mediaHash ?? null}
		detail={t("added.accounts.inUse")}
		highlighted
	>
		{#snippet actions()}
			<CheckIcon weight="bold" class="mr-2 size-5 text-primary" />
		{/snippet}
	</AccountRow>
{:catch}
	<AccountRow
		profileId={data.ourProfileId}
		name={null}
		photo={null}
		detail={t("added.accounts.inUse")}
		highlighted
	/>
{/await}

{#each others ?? [] as account (account.profileId)}
	<AccountRow
		{...account}
		detail={t("added.accounts.lastUsed", {
			date: formatDate({
				date: new Date(account.lastUsed),
				preset: "monthDay",
			}),
		})}
	>
		{#snippet actions()}
			<Button
				variant="ghost"
				size="icon-lg"
				disabled={busy}
				aria-label={t("added.accounts.removeOf", {
					name: nameOf(account),
				})}
				onclick={() => (removing = account)}
			>
				<TrashIcon />
			</Button>
			<Button
				disabled={busy}
				aria-busy={switchingTo === account.profileId}
				onclick={() => switchTo(account.profileId)}
			>
				{#if switchingTo === account.profileId}<Spinner />{/if}
				{t("added.accounts.switch")}
			</Button>
		{/snippet}
	</AccountRow>
{/each}

{#if others !== null}
	{#if others.length + 1 < MOST_ACCOUNTS}
		<Button
			size="lg"
			variant="secondary"
			disabled={busy}
			onclick={() => (adding = true)}
		>
			<PlusIcon weight="bold" />
			{t("added.accounts.add")}
		</Button>
	{:else}
		<p class="px-4 text-sm text-muted-foreground">
			{t("added.accounts.full")}
		</p>
	{/if}
{/if}

<ul class="flex flex-col gap-2 rounded-2xl bg-card p-4 text-sm">
	<li>{t("added.accounts.about.keychain")}</li>
	<li>{t("added.accounts.about.separate")}</li>
	<!-- While it is hidden nothing may hint at it. -->
	{#if privateHistory.open}
		<li>{t("added.accounts.about.history")}</li>
	{/if}
	<li>{t("added.accounts.about.push")}</li>
</ul>
{#if currentPlatform() === "ios"}
	<SwitchField
		title={t("added.accounts.confirm")}
		disabled={busy}
		bind:checked={
			() => preferencesSnapshot().confirmAccountSwitch,
			(enabled) => void setGuard(enabled)
		}
	/>
{/if}

<AlertDialog.Root bind:open={adding}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.accounts.addDialog.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{#await profile then { displayName }}
					{t("added.accounts.addDialog.description", {
						name:
							displayName ??
							t("added.accounts.unnamed", {
								id: String(data.ourProfileId),
							}),
					})}
				{/await}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel size="lg" disabled={busy}>
				{t("common.actions.cancel")}
			</AlertDialog.Cancel>
			<Button
				size="lg"
				aria-busy={busy}
				disabled={busy}
				onclick={() =>
					void run(
						() => addAccount(data.ourProfileId),
						t("added.accounts.addFailed"),
					)}
			>
				{#if busy}<Spinner />{/if}
				{t("added.accounts.continue")}
			</Button>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>

<AlertDialog.Root
	bind:open={() => removing !== null, (open) => !open && (removing = null)}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.accounts.removeDialog.title", {
					name: removing ? nameOf(removing) : "",
				})}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.accounts.removeDialog.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel size="lg">
				{t("common.actions.cancel")}
			</AlertDialog.Cancel>
			<AlertDialog.Action
				size="lg"
				variant="destructive"
				onclick={() => {
					const id = removing?.profileId;
					removing = null;
					if (id === undefined) return;
					void run(async () => {
						await removeAccount(id);
						await load();
					}, t("added.accounts.listFailed"));
				}}
			>
				{t("added.accounts.remove")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
