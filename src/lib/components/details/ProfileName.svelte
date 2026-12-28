<script lang="ts">
	import IdentificationCardIcon from "phosphor-svelte/lib/IdentificationCardIcon";
	import XIcon from "phosphor-svelte/lib/XIcon";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import {
		declineName,
		giveDetails,
		nameFromChat,
		offeredName,
		ownNameOf,
	} from "#lib/details/details.svelte.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { Profile } from "#lib/model/users/profiles.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";
	import NameSheet from "./NameSheet.svelte";

	let {
		profile,
		ourProfileId,
		note,
		using = $bindable(),
	}: {
		/** As Grindr has him. */
		profile: Pick<
			Profile,
			"profileId" | "displayName" | "medias" | "aboutMe"
		>;
		ourProfileId: number;
		note: string | null;
		/** Opened from the name itself. */
		using: boolean;
	} = $props();

	let writing = $state(false);

	const { profileId, displayName } = $derived(profile);
	const owner = $derived({
		profileId,
		name: displayName,
		photo: profile.medias[0]?.mediaHash ?? null,
	});
	const name = $derived(ownNameOf(profileId));
	const offered = $derived(
		offeredName({
			...{ owner, ourProfileId, note },
			about: profile.aboutMe,
		}),
	);
	const written = $derived(
		writing ? nameFromChat({ profileId, ourProfileId }) : null,
	);

	async function run(work: () => Promise<void>): Promise<boolean> {
		try {
			await work();
			return true;
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.names.saveFailed"), error });
			return false;
		}
	}

	const set = (wanted: string | null) =>
		run(() => giveDetails(owner, { displayName: wanted }));

	async function save(wanted: string) {
		const saved = await set(wanted);
		if (saved) toast.success(t("added.names.saved", { name: wanted }));
		return saved;
	}

	async function remove() {
		const before = name;
		if (!(await set(null))) return;
		using = false;
		toast.success(t("added.names.removed"), {
			action: {
				label: t("added.phones.undo"),
				onClick: () => void set(before),
			},
		});
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(name ?? "");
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

{#if name === null}
	<button
		type="button"
		data-slot="add-name"
		onclick={() => (writing = true)}
		class="flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-dashed border-primary ps-3.5 pe-4.5 font-medium text-primary"
	>
		<IdentificationCardIcon weight="bold" class="size-5 shrink-0" />
		{t("added.names.add")}
	</button>
{/if}

{#if offered !== null}
	<div
		class="order-last flex basis-full items-center gap-2 rounded-3xl border bg-secondary/40 py-2.5 ps-4 pe-2"
		data-slot="name-found"
	>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<span class="truncate font-medium" translate="no">
				{offered.name}
			</span>
			<span class="text-sm text-muted-foreground">
				{t(
					(
						{
							note: "added.names.fromNote",
							profile: "added.names.fromProfile",
							chat: "added.names.fromChat",
						} as const
					)[offered.from],
				)}
			</span>
		</span>
		<Button
			class="h-11 rounded-full px-5"
			onclick={() => void save(offered.name)}
		>
			{t("added.phones.save")}
		</Button>
		<Button
			variant="ghost"
			size="icon-lg"
			class="size-11 rounded-full"
			aria-label={t("added.names.dismiss")}
			onclick={() => void run(() => declineName(owner, offered.name))}
		>
			<XIcon />
		</Button>
	</div>
{/if}

<NameSheet
	bind:open={writing}
	onGrindr={displayName}
	current={name}
	note={note ?? ""}
	about={profile.aboutMe}
	{written}
	onsave={save}
/>

<Drawer.Root bind:open={using}>
	<Drawer.Content class="mx-auto max-w-160">
		<Drawer.Header>
			<Drawer.Title>
				<span translate="no">{name ?? ""}</span>
			</Drawer.Title>
		</Drawer.Header>
		<Drawer.Body class="flex flex-col gap-1 px-4 py-1" data-autofocus>
			{#if displayName}
				<p class="text-center" translate="no">
					{t("added.names.onGrindr", { name: displayName })}
				</p>
			{/if}
			<p class="text-center text-sm text-muted-foreground">
				{t("added.phones.private")}
			</p>
		</Drawer.Body>
		<Drawer.Footer>
			<Button
				variant="secondary"
				onclick={() => {
					using = false;
					writing = true;
				}}
			>
				{t("added.names.change")}
			</Button>
			<Button variant="secondary" onclick={() => void copy()}>
				{t("added.names.copy")}
			</Button>
			<Button variant="secondary" onclick={() => void remove()}>
				{t("added.names.remove")}
			</Button>
		</Drawer.Footer>
	</Drawer.Content>
</Drawer.Root>
