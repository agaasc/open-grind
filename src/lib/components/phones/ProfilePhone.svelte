<script lang="ts">
	import ChatCircleIcon from "phosphor-svelte/lib/ChatCircleIcon";
	import CopyIcon from "phosphor-svelte/lib/CopyIcon";
	import PhoneIcon from "phosphor-svelte/lib/PhoneIcon";
	import WhatsappLogoIcon from "phosphor-svelte/lib/WhatsappLogoIcon";
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { hasCode, showNumber } from "#lib/phones/number.ts";
	import {
		phoneOf,
		savePhones,
		sentBy,
		wantsPhone,
	} from "#lib/phones/phones.svelte.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import { openExternalLink } from "#lib/platform/link-opener.ts";
	import PhoneSheet from "./PhoneSheet.svelte";

	let {
		profile,
		ourProfileId,
	}: {
		profile: Pick<Profile, "profileId" | "displayName" | "medias">;
		ourProfileId: number;
	} = $props();

	let choosing = $state(false);
	let using = $state(false);

	const { profileId } = $derived(profile);
	const number = $derived(phoneOf(profileId));
	const sent = () => sentBy({ profileId, ourProfileId });
	const offered = $derived(
		wantsPhone(profileId)
			? (sent().find(({ sure }) => sure) ?? null)
			: null,
	);

	async function set(wanted: string | null): Promise<boolean> {
		const owner = {
			profileId,
			name: profile.displayName,
			photo: profile.medias[0]?.mediaHash ?? null,
		};
		try {
			await savePhones([{ owner, number: wanted }]);
			return true;
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.phones.saveFailed"), error });
			return false;
		}
	}

	async function save(wanted: string): Promise<boolean> {
		const saved = await set(wanted);
		if (saved)
			toast.success(
				t("added.phones.saved", { number: showNumber(wanted) }),
			);
		return saved;
	}

	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			using = false;
			toast.success(t("added.phones.copied"));
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.phones.copyFailed"), error });
		}
	}

	async function remove() {
		const before = number;
		if (!(await set(null))) return;
		using = false;
		toast.success(t("added.phones.removed"), {
			action: {
				label: t("added.phones.undo"),
				onClick: () => void set(before),
			},
		});
	}

	function saveOffered() {
		if (offered === null) return;
		// Without its code the window asks for it.
		if (hasCode(offered.number)) void save(offered.number);
		else choosing = true;
	}

	const uses = $derived(
		number === null
			? []
			: [
					{
						name: t("added.phones.call"),
						Icon: PhoneIcon,
						run: () => openExternalLink(`tel:${number}`),
					},
					{
						name: t("added.phones.message"),
						Icon: ChatCircleIcon,
						run: () => openExternalLink(`sms:${number}`),
					},
					...(hasCode(number)
						? [
								{
									name: "WhatsApp",
									Icon: WhatsappLogoIcon,
									run: () =>
										openExternalLink(
											`https://wa.me/${number.slice(1)}`,
										),
								},
							]
						: []),
					{
						name: t("added.phones.copy"),
						Icon: CopyIcon,
						run: () => void copy(number),
					},
				],
	);

	dismissOnBackGesture({
		active: () => using,
		dismiss: () => (using = false),
	});
</script>

<button
	type="button"
	data-slot="profile-phone"
	onclick={() => (number === null ? (choosing = true) : (using = true))}
	class={[
		"flex min-h-11 max-w-full items-center gap-2 rounded-full ps-3.5 pe-4.5 text-primary",
		number === null
			? "border-[1.5px] border-dashed border-primary font-medium"
			: "bg-primary/15 font-semibold",
	]}
>
	<PhoneIcon
		weight={number === null ? "bold" : "fill"}
		class="size-5 shrink-0"
	/>
	{#if number === null}
		{t("added.phones.add")}
	{:else}
		<span class="truncate" translate="no">{showNumber(number)}</span>
	{/if}
</button>

{#if offered !== null}
	<div
		class="order-last flex basis-full items-center gap-2 rounded-3xl border bg-secondary/40 py-2.5 ps-4 pe-2"
		data-slot="phone-found"
	>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="truncate font-medium" translate="no">
				{showNumber(offered.number)}
			</span>
			<span class="text-sm text-muted-foreground">
				{t("added.phones.sentInChat")}
			</span>
		</span>
		<Button class="h-11 rounded-full px-5" onclick={saveOffered}>
			{t("added.phones.save")}
		</Button>
		<Button
			variant="ghost"
			size="icon-lg"
			class="size-11 rounded-full"
			aria-label={t("added.phones.dismiss")}
			onclick={() => void set(null)}
		>
			<XIcon />
		</Button>
	</div>
{/if}

<PhoneSheet
	bind:open={choosing}
	name={profile.displayName}
	current={number}
	{sent}
	onsave={save}
/>

<Drawer.Root bind:open={using}>
	<Drawer.Content class="mx-auto max-w-160">
		<Drawer.Header>
			<Drawer.Title>
				<span translate="no">{showNumber(number ?? "")}</span>
			</Drawer.Title>
		</Drawer.Header>
		<Drawer.Body class="flex flex-col gap-4 px-4 py-1" data-autofocus>
			<div class="flex gap-2">
				{#each uses as { name, Icon, run } (name)}
					<button
						type="button"
						onclick={run}
						class="flex min-h-19 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-3xl bg-secondary text-sm font-medium"
					>
						<Icon class="size-5.5 text-primary" />
						<span class="max-w-full truncate px-1">{name}</span>
					</button>
				{/each}
			</div>
			<p class="text-center text-sm text-muted-foreground">
				{number !== null && !hasCode(number)
					? t("added.phones.needsCode")
					: t("added.phones.private")}
			</p>
		</Drawer.Body>
		<Drawer.Footer>
			<Button
				variant="secondary"
				onclick={() => {
					using = false;
					choosing = true;
				}}
			>
				{t("added.phones.change")}
			</Button>
			<Button variant="secondary" onclick={() => void remove()}>
				{t("added.phones.remove")}
			</Button>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>
