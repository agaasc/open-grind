<script lang="ts">
	import CopyIcon from "phosphor-svelte/lib/CopyIcon";
	import OpenIcon from "phosphor-svelte/lib/ArrowSquareOutIcon";
	import PlusIcon from "phosphor-svelte/lib/PlusIcon";
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import { extra } from "#lib/extras/extras.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { showNumber } from "#lib/phones/number.ts";
	import { phoneOf } from "#lib/phones/phones.svelte.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import { openExternalLink } from "#lib/platform/link-opener.ts";
	import type { SocialAccount } from "#lib/socials/model.ts";
	import {
		accountLink,
		byNumber,
		networkName,
	} from "#lib/socials/networks.ts";
	import {
		accountsOf,
		declineAccount,
		offeredBy,
		replaceAccount,
	} from "#lib/socials/socials.svelte.ts";
	import AccountSheet from "./AccountSheet.svelte";
	import { NETWORK_ICONS } from "./network-icons";

	let {
		profile,
		ourProfileId,
	}: {
		profile: Pick<Profile, "profileId" | "displayName" | "medias">;
		ourProfileId: number;
	} = $props();

	let editing = $state(false);
	let using = $state(false);
	/** The one that is used or changed. */
	let chosen = $state.raw<SocialAccount | null>(null);

	const { profileId } = $derived(profile);
	const accounts = $derived(accountsOf(profileId));
	const offered = $derived(offeredBy({ profileId, ourProfileId })[0] ?? null);
	const owner = $derived({
		profileId,
		name: profile.displayName,
		photo: profile.medias[0]?.mediaHash ?? null,
	});
	const show = ({ network, handle }: SocialAccount) =>
		byNumber(network) ? showNumber(handle) : handle;
	const place = ({ network }: SocialAccount) =>
		networkName(network) ?? t("added.socials.other");
	const link = $derived(chosen === null ? null : accountLink(chosen));

	async function run(work: () => Promise<void>): Promise<boolean> {
		try {
			await work();
			return true;
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.socials.saveFailed"), error });
			return false;
		}
	}

	async function keep(next: SocialAccount, old: SocialAccount | null) {
		const saved = await run(() => replaceAccount(owner, { old, next }));
		if (saved)
			toast.success(t("added.socials.saved", { network: place(next) }));
		return saved;
	}

	async function remove() {
		const old = chosen;
		if (old === null) return;
		if (!(await run(() => replaceAccount(owner, { old, next: null }))))
			return;
		using = false;
		toast.success(t("added.socials.removed", { network: place(old) }), {
			action: {
				label: t("added.phones.undo"),
				onClick: () =>
					void run(() =>
						replaceAccount(owner, { old: null, next: old }),
					),
			},
		});
	}

	async function copy() {
		if (chosen === null) return;
		try {
			await navigator.clipboard.writeText(chosen.handle);
			using = false;
			toast.success(t("added.socials.copied"));
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.socials.copyFailed"), error });
		}
	}

	dismissOnBackGesture({
		active: () => using,
		dismiss: () => (using = false),
	});
</script>

{#each accounts as account (`${account.network} ${account.handle}`)}
	{@const Icon = NETWORK_ICONS[account.network]}
	<button
		type="button"
		data-slot="profile-account"
		aria-label="{place(account)}: {show(account)}"
		onclick={() => {
			chosen = account;
			using = true;
		}}
		class="flex min-h-11 max-w-full items-center gap-2 rounded-full bg-primary/15 ps-3.5 pe-4.5 font-semibold text-primary"
	>
		<Icon weight="fill" class="size-5 shrink-0" />
		<span class="truncate" translate="no">{show(account)}</span>
	</button>
{/each}
<!-- Otherwise they have their places among his details. -->
{#if !extra("details")}
	<button
		type="button"
		data-slot="add-account"
		onclick={() => {
			chosen = null;
			editing = true;
		}}
		class="flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-dashed border-primary ps-3.5 pe-4.5 font-medium text-primary"
	>
		<PlusIcon weight="bold" class="size-5 shrink-0" />
		{t("added.socials.add")}
	</button>
{/if}

{#if offered !== null}
	<div
		class="order-last flex basis-full items-center gap-2 rounded-3xl border bg-secondary/40 py-2.5 ps-4 pe-2"
		data-slot="account-found"
	>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="truncate font-medium" translate="no">
				{place(offered)}: {show(offered)}
			</span>
			<span class="text-sm text-muted-foreground">
				{t("added.socials.sentInChat")}
			</span>
		</span>
		<Button
			class="h-11 rounded-full px-5"
			onclick={() => void keep(offered, null)}
		>
			{t("added.phones.save")}
		</Button>
		<Button
			variant="ghost"
			size="icon-lg"
			class="size-11 rounded-full"
			aria-label={t("added.socials.dismiss")}
			onclick={() => void run(() => declineAccount(owner, offered))}
		>
			<XIcon />
		</Button>
	</div>
{/if}

<AccountSheet
	bind:open={editing}
	current={chosen}
	phone={phoneOf(profileId)}
	onsave={(next) => keep(next, chosen)}
/>

<Drawer.Root bind:open={using}>
	<Drawer.Content class="mx-auto max-w-160">
		<Drawer.Header>
			<Drawer.Title>
				{#if chosen !== null}
					<span translate="no">{show(chosen)}</span>
				{/if}
			</Drawer.Title>
		</Drawer.Header>
		<Drawer.Body class="flex flex-col gap-4 px-4 py-1" data-autofocus>
			<div class="flex gap-2">
				{#if link !== null && chosen !== null}
					<button
						type="button"
						onclick={() => openExternalLink(link)}
						class="flex min-h-19 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-3xl bg-secondary text-sm font-medium"
					>
						<OpenIcon class="size-5.5 text-primary" />
						{chosen.network === "other"
							? t("added.socials.openLink")
							: t("added.socials.open", {
									network: place(chosen),
								})}
					</button>
				{/if}
				<button
					type="button"
					onclick={() => void copy()}
					class="flex min-h-19 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-3xl bg-secondary text-sm font-medium"
				>
					<CopyIcon class="size-5.5 text-primary" />
					{t("added.phones.copy")}
				</button>
			</div>
			<p class="text-center text-sm text-muted-foreground">
				{t("added.phones.private")}
			</p>
		</Drawer.Body>
		<Drawer.Footer>
			<Button
				variant="secondary"
				onclick={() => {
					using = false;
					editing = true;
				}}
			>
				{t("added.socials.change")}
			</Button>
			<Button variant="secondary" onclick={() => void remove()}>
				{t("added.socials.remove")}
			</Button>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>
