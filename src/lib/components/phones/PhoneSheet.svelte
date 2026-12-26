<script lang="ts">
	import AddressBookIcon from "phosphor-svelte/lib/AddressBookIcon";
	import CheckIcon from "phosphor-svelte/lib/CheckIcon";
	import { untrack } from "svelte";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import * as ResponsiveDialog from "#lib/components/ui/responsive-dialog/index.ts";
	import { formatDate } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { contactsOffered, pickFromContacts } from "#lib/phones/contacts.ts";
	import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
	import type { FoundNumber } from "#lib/phones/find.ts";
	import {
		cleanNumber,
		hasCode,
		isCode,
		isNumber,
		sameNumber,
		showNumber,
		withCode,
	} from "#lib/phones/number.ts";
	import { codesToOffer } from "#lib/phones/phones.svelte.ts";
	import CodeField from "./CodeField.svelte";

	let {
		open = $bindable(),
		name,
		current,
		sent,
		fromContacts = false,
		onsave,
	}: {
		open: boolean;
		name: string | null;
		current: string | null;
		/** What he sent in the chats. */
		sent: () => FoundNumber[];
		/** Opens the contacts at once. */
		fromContacts?: boolean;
		/** Answers whether it was saved. */
		onsave: (number: string) => Promise<boolean>;
	} = $props();

	const fieldId = $props.id();

	let typed = $state("");
	let code = $state("");
	let asking = $state(false);
	let busy = $state(false);
	let found = $state.raw<FoundNumber[]>([]);

	const number = $derived(cleanNumber(typed));
	const codes = $derived(asking ? codesToOffer() : []);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			typed = current === null ? "" : showNumber(current);
			look();
			// Chats of other accounts are read only once they are needed.
			oldChats
				.load()
				.then(look)
				.catch((error: unknown) => console.error(error));
			code = "";
			asking = false;
			if (fromContacts) void choose();
		});
	});

	function look() {
		found = sent();
		const [first] = found;
		if (typed === "" && first?.sure) typed = showNumber(first.number);
	}

	async function choose() {
		if (busy) return;
		busy = true;
		try {
			const picked = await pickFromContacts();
			if (picked !== null) typed = showNumber(picked);
		} catch (error) {
			console.error(error);
			showErrorToast({ label: t("added.phones.contactFailed"), error });
		} finally {
			busy = false;
		}
	}

	async function save(wanted: string) {
		if (busy) return;
		busy = true;
		if (await onsave(wanted)) open = false;
		busy = false;
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!isNumber(number)) return;
		if (hasCode(number)) void save(number);
		else if (!asking) asking = true;
		else if (isCode(code)) void save(withCode({ number, code }));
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
						{#if asking}
							{t("added.phones.whichCode")}
						{:else if name}
							{t("added.phones.of", { name })}
						{:else}
							{t("added.phones.one")}
						{/if}
					</ResponsiveDialog.Title>
					{#if asking}
						<ResponsiveDialog.Description>
							{t("added.phones.noCode", {
								number: showNumber(number),
							})}
						</ResponsiveDialog.Description>
					{/if}
				</ResponsiveDialog.Header>
				<ResponsiveDialog.Body
					class="flex flex-col gap-3 overflow-y-auto py-2"
					drawerClass="px-4"
				>
					{#if asking}
						<div class="flex items-center gap-3">
							<CodeField
								bind:code
								label={t("added.phones.code")}
								focused
							/>
							<span class="min-w-0 truncate" translate="no">
								{isCode(code)
									? showNumber(withCode({ number, code }))
									: showNumber(number)}
							</span>
						</div>
						{#if codes.length > 0}
							<div class="flex flex-wrap gap-2">
								{#each codes as one (one)}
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
					{:else}
						<label
							for={fieldId}
							class="px-1 text-sm text-muted-foreground"
						>
							{t("added.phones.field")}
						</label>
						<Input
							id={fieldId}
							type="tel"
							autocomplete="off"
							maxlength={30}
							bind:value={typed}
						/>
						{#if found.length > 0}
							<h3 class="px-1 pt-2 text-sm text-muted-foreground">
								{t("added.phones.fromChat")}
							</h3>
							<div class="flex flex-col">
								{#each found as one (one.number)}
									{@const chosen = sameNumber(
										one.number,
										number,
									)}
									<button
										type="button"
										aria-pressed={chosen}
										onclick={() =>
											(typed = showNumber(one.number))}
										class="flex min-h-17 w-full items-center gap-3 border-b px-1.5 py-2 text-start last:border-b-0"
									>
										<span
											class="flex min-w-0 flex-1 flex-col gap-0.5"
											translate="no"
										>
											<span class="font-medium">
												{showNumber(one.number)}
											</span>
											<span
												class="line-clamp-2 text-sm wrap-break-word text-muted-foreground"
											>
												“{one.quote}”, {formatDate({
													date: one.at,
													preset: "monthDay",
												})}
											</span>
										</span>
										<span
											aria-hidden="true"
											class={[
												"grid size-6.5 shrink-0 place-items-center rounded-full",
												chosen
													? "bg-primary text-primary-foreground"
													: "border-2 border-muted-foreground/60",
											]}
										>
											{#if chosen}
												<CheckIcon
													weight="bold"
													class="size-4"
												/>
											{/if}
										</span>
									</button>
								{/each}
							</div>
						{/if}
						{#if contactsOffered()}
							<Button
								variant="secondary"
								size="lg"
								disabled={busy}
								onclick={() => void choose()}
							>
								<AddressBookIcon class="size-5" />
								{t("added.phones.contacts")}
							</Button>
						{/if}
					{/if}
				</ResponsiveDialog.Body>
				<ResponsiveDialog.Footer>
					<Button
						type="submit"
						disabled={busy ||
							!isNumber(number) ||
							(asking && !isCode(code))}
					>
						{t("added.phones.save")}
					</Button>
					{#if asking}
						<Button
							variant="secondary"
							disabled={busy}
							onclick={() => void save(number)}
						>
							{t("added.phones.withoutCode")}
						</Button>
					{/if}
				</ResponsiveDialog.Footer>
			</form>
		</ResponsiveDialog.Content>
	{/snippet}
</ResponsiveDialog.Root>
