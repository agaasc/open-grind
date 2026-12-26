<script lang="ts">
	import { untrack } from "svelte";

	import CodeField from "#lib/components/phones/CodeField.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import {
		hasCode,
		isCode,
		showNumber,
		withCode,
	} from "#lib/phones/number.ts";
	import { codesToOffer } from "#lib/phones/phones.svelte.ts";
	import {
		type Network,
		NETWORKS,
		type SocialAccount,
	} from "#lib/socials/model.ts";
	import {
		byNumber,
		networkName,
		readHandle,
	} from "#lib/socials/networks.ts";
	import { NETWORK_ICONS } from "./network-icons";

	let {
		open = $bindable(),
		current,
		phone,
		onsave,
	}: {
		open: boolean;
		/** The one to change, null for a new one. */
		current: SocialAccount | null;
		/** His saved phone number, for places that go by one. */
		phone: string | null;
		/** Answers whether it was saved. */
		onsave: (account: SocialAccount) => Promise<boolean>;
	} = $props();

	const fieldId = $props.id();

	let network = $state<Network>("instagram");
	let typed = $state("");
	let code = $state("");
	let busy = $state(false);

	const numbered = $derived(byNumber(network));
	const handle = $derived(readHandle({ network, typed }));
	const codeless = $derived(numbered && handle !== null && !hasCode(handle));
	const ready = $derived(handle !== null && (!codeless || isCode(code)));

	$effect(() => {
		if (!open) return;
		untrack(() => {
			network = current?.network ?? "instagram";
			typed = current?.handle ?? "";
			code = "";
		});
	});

	function choose(next: Network) {
		const was = numbered;
		network = next;
		if (was !== byNumber(next)) typed = "";
		if (byNumber(next) && typed === "" && phone !== null)
			typed = showNumber(phone);
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy || handle === null || !ready) return;
		busy = true;
		const full = codeless ? withCode({ number: handle, code }) : handle;
		if (await onsave({ network, handle: full })) open = false;
		busy = false;
	}
</script>

<ResponsiveDialog.Root bind:open>
	{#snippet children()}
		<ResponsiveDialog.Content
			class="flex max-h-[85dvh] flex-col"
			dialogProps={{ showCloseButton: true }}
		>
			<form class="contents" onsubmit={submit}>
				<ResponsiveDialog.Header>
					<ResponsiveDialog.Title>
						{current === null
							? t("added.socials.add")
							: t("added.socials.change")}
					</ResponsiveDialog.Title>
				</ResponsiveDialog.Header>
				<ResponsiveDialog.Body
					class="flex flex-col gap-3 overflow-y-auto py-2"
					drawerClass="px-4"
				>
					<div
						role="group"
						aria-label={t("added.socials.where")}
						class="grid grid-cols-3 gap-2"
					>
						{#each NETWORKS as one (one)}
							{@const Icon = NETWORK_ICONS[one]}
							<button
								type="button"
								aria-pressed={network === one}
								onclick={() => choose(one)}
								class={[
									"flex min-h-17 min-w-0 flex-col items-center justify-center gap-1 rounded-3xl border-2 text-sm font-medium",
									network === one
										? "border-primary bg-primary/15 text-primary"
										: "border-transparent bg-secondary",
								]}
							>
								<Icon class="size-5.5" />
								<span class="max-w-full truncate px-1">
									{networkName(one) ??
										t("added.socials.other")}
								</span>
							</button>
						{/each}
					</div>
					<label
						for={fieldId}
						class="px-1 text-sm text-muted-foreground"
					>
						{numbered
							? t("added.phones.field")
							: t("added.socials.field")}
					</label>
					<Input
						id={fieldId}
						type={numbered ? "tel" : "text"}
						autocomplete="off"
						autocapitalize="none"
						spellcheck={false}
						maxlength={200}
						bind:value={typed}
					/>
					{#if codeless && handle !== null}
						<p class="px-1 text-sm text-muted-foreground">
							{t("added.phones.noCode", {
								number: showNumber(handle),
							})}
						</p>
						<div class="flex flex-wrap items-center gap-2">
							<CodeField
								bind:code
								label={t("added.phones.code")}
							/>
							{#each codesToOffer() as one (one)}
								<Button
									variant={code === one
										? "default"
										: "secondary"}
									class="h-11 rounded-full px-4"
									aria-pressed={code === one}
									onclick={() => (code = one)}
								>
									+{one}
								</Button>
							{/each}
						</div>
					{/if}
				</ResponsiveDialog.Body>
				<ResponsiveDialog.Footer>
					<Button type="submit" disabled={busy || !ready}>
						{t("added.phones.save")}
					</Button>
				</ResponsiveDialog.Footer>
			</form>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
