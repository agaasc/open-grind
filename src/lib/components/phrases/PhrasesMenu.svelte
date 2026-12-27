<script lang="ts">
	import ArrowUpIcon from "phosphor-svelte/lib/ArrowUpIcon";
	import CaretRightIcon from "phosphor-svelte/lib/CaretRightIcon";
	import PencilSimpleIcon from "phosphor-svelte/lib/PencilSimpleIcon";
	import TrashIcon from "phosphor-svelte/lib/TrashIcon";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import ApiErrorDisplay from "#lib/components/feedback/ApiErrorDisplay.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import * as Drawer from "#lib/components/ui/drawer/index.ts";
	import { Label } from "#lib/components/ui/label/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { Switch } from "#lib/components/ui/switch/index.ts";
	import { Textarea } from "#lib/components/ui/textarea/index.ts";
	import { t } from "#lib/i18n/index.ts";
	import type { OtherCopy } from "#lib/phrases/model.ts";
	import type { PhrasesState } from "#lib/phrases/phrases-state.svelte.ts";
	import { dismissOnBackGesture } from "#lib/platform/back-gesture-event.svelte.ts";

	type Source = "account" | "device";
	type Row = { id: string; text: string; source: Source };
	type Page = "list" | "edit" | "write" | "import";

	let {
		open = $bindable(),
		phrases,
		onsend,
		onpick,
		onCloseAutoFocus,
	}: {
		open: boolean;
		phrases: PhrasesState;
		onsend: (text: string) => Promise<void>;
		/** Into the field, to change it before it is sent. */
		onpick: (text: string) => void;
		onCloseAutoFocus?: (event: Event) => void;
	} = $props();

	const fieldId = $props.id();

	let shown = $state<Page>("list");
	let backTo: Page = "list";
	let text = $state("");
	let changing = $state.raw<Row | null>(null);
	let toAccount = $state(true);
	let busy = $state(false);

	$effect(() => {
		if (!open) return;
		shown = "list";
		void phrases.load();
	});

	const rows = (source: Source): Row[] =>
		(
			(source === "account" ? phrases.onAccount : phrases.onDevice) ?? []
		).map(({ id, text }) => ({ id, text, source }));
	const account = $derived(open ? rows("account") : []);
	const device = $derived(open ? rows("device") : []);
	const none = $derived(account.length === 0 && device.length === 0);
	const waiting = $derived(phrases.loading && phrases.onAccount === null);
	const title = $derived(
		shown === "write"
			? changing === null
				? t("added.phrases.new")
				: t("added.phrases.change")
			: shown === "import"
				? t("added.phrases.import")
				: t("added.phrases.title"),
	);

	/** Answers whether it worked, and says so when it did not. */
	async function attempt(
		action: () => Promise<unknown>,
		label = t("added.phrases.saveFailed"),
	): Promise<boolean> {
		if (busy) return false;
		busy = true;
		try {
			await action();
			return true;
		} catch (error) {
			console.error(error);
			showErrorToast({ label, error });
			return false;
		} finally {
			busy = false;
		}
	}

	async function send(row: Row) {
		const label = t("chat.composer.errors.sendFailed");
		if (await attempt(() => onsend(row.text), label)) open = false;
	}

	function pick(row: Row) {
		onpick(row.text);
		open = false;
	}

	function write(row: Row | null) {
		backTo = row === null ? "list" : "edit";
		changing = row;
		text = row?.text ?? "";
		toAccount = true;
		shown = "write";
	}

	function save(): Promise<unknown> {
		const wanted = text.trim();
		if (changing === null)
			return toAccount
				? phrases.addToAccount(wanted)
				: phrases.addToDevice([wanted]);
		const { id, source } = changing;
		if (wanted === changing.text) return Promise.resolve();
		return source === "account"
			? phrases.changeOnAccount({ id, text: wanted })
			: phrases.setOnDevice({ id, text: wanted });
	}

	async function submit() {
		if (text.trim() === "") return;
		if (await attempt(save)) shown = backTo;
	}

	async function remove({ id, text: gone, source }: Row) {
		const removed = await attempt(() =>
			source === "account"
				? phrases.removeFromAccount(id)
				: phrases.setOnDevice({ id, text: null }),
		);
		if (!removed) return;
		toast.success(t("added.phrases.deleted"), {
			action: {
				label: t("added.phrases.undo"),
				onClick: () =>
					void attempt(() =>
						source === "account"
							? phrases.addToAccount(gone)
							: phrases.setOnDevice({ id, text: gone }),
					),
			},
		});
	}

	async function importFrom(copy: OtherCopy) {
		let added = 0;
		const done = await attempt(async () => {
			added = await phrases.addToDevice(
				copy.phrases.map(({ text }) => text),
			);
		});
		if (!done) return;
		shown = "list";
		if (added === 0) toast.info(t("added.phrases.allThere"));
		else toast.success(t("added.phrases.imported", { count: added }));
	}

	function goBack() {
		if (shown === "list") open = false;
		else shown = shown === "write" ? backTo : "list";
	}

	dismissOnBackGesture({ active: () => open, dismiss: goBack });
</script>

{#snippet list({ rows, name }: { rows: Row[]; name: string })}
	{#if rows.length > 0}
		{#if device.length > 0}
			<h3 class="px-2 pt-3 pb-1 text-sm text-muted-foreground">{name}</h3>
		{/if}
		<ul class="flex flex-col">
			{#each rows as row (row.id)}
				<li
					class="flex min-h-16.5 items-center gap-2 border-b py-1 ps-2 last:border-b-0"
				>
					{#if shown === "edit"}
						<span
							class="min-w-0 flex-1 py-1 wrap-break-word whitespace-pre-line"
							translate="no"
						>
							{row.text}
						</span>
						<Button
							variant="secondary"
							size="icon-lg"
							class="size-11 shrink-0 rounded-full"
							aria-label={t("added.phrases.changeOne", {
								text: row.text,
							})}
							disabled={busy}
							onclick={() => write(row)}
						>
							<PencilSimpleIcon class="size-5" />
						</Button>
						<Button
							variant="destructive"
							size="icon-lg"
							class="size-11 shrink-0 rounded-full"
							aria-label={t("added.phrases.deleteOne", {
								text: row.text,
							})}
							disabled={busy}
							onclick={() => void remove(row)}
						>
							<TrashIcon class="size-5" />
						</Button>
					{:else}
						<button
							type="button"
							class="min-h-11 min-w-0 flex-1 text-start"
							onclick={() => pick(row)}
						>
							<span
								class="line-clamp-3 wrap-break-word whitespace-pre-line"
								translate="no"
							>
								{row.text}
							</span>
						</button>
						<Button
							size="icon-lg"
							class="size-11 shrink-0 rounded-full"
							aria-label={t("added.phrases.send", {
								text: row.text,
							})}
							disabled={busy}
							onclick={() => void send(row)}
						>
							<ArrowUpIcon weight="bold" class="size-5" />
						</Button>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

<Drawer.Root bind:open>
	<Drawer.Content class="mx-auto max-w-160" {onCloseAutoFocus}>
		<Drawer.Header class="flex flex-row items-center justify-between">
			<div class="flex flex-1 justify-start">
				{#if shown === "write" || shown === "import"}
					<Button variant="link" onclick={goBack}>
						{t("added.phrases.back")}
					</Button>
				{/if}
			</div>
			<Drawer.Title>{title}</Drawer.Title>
			<div class="flex flex-1 justify-end">
				{#if shown === "edit"}
					<Button variant="link" onclick={() => (shown = "list")}>
						{t("added.phrases.done")}
					</Button>
				{:else if shown === "list" && !none}
					<Button variant="link" onclick={() => (shown = "edit")}>
						{t("added.phrases.edit")}
					</Button>
				{/if}
			</div>
		</Drawer.Header>
		<Drawer.Body
			class="flex max-h-[60dvh] flex-col overflow-y-auto px-4 py-1"
			data-autofocus
		>
			{#if shown === "write"}
				<label for={fieldId} class="sr-only">{title}</label>
				<Textarea
					id={fieldId}
					bind:value={text}
					class="max-h-60 min-h-28"
					placeholder={t("added.phrases.placeholder")}
				/>
				{#if changing === null}
					<Label
						for="{fieldId}-account"
						class="flex min-h-17 items-center gap-3 px-2 py-2"
					>
						<span class="flex min-w-0 flex-1 flex-col gap-1">
							<span>{t("added.phrases.toAccount")}</span>
							<span
								class="text-sm font-normal text-muted-foreground"
							>
								{toAccount
									? t("added.phrases.toAccountNote")
									: t("added.phrases.toDeviceNote")}
							</span>
						</span>
						<Switch
							id="{fieldId}-account"
							bind:checked={toAccount}
						/>
					</Label>
				{/if}
			{:else if shown === "import"}
				{#each phrases.toImport as copy (copy.profileId)}
					<button
						type="button"
						disabled={busy}
						onclick={() => void importFrom(copy)}
						class="flex min-h-16.5 w-full items-center gap-3 border-b px-2 py-2 text-start last:border-b-0"
					>
						<span class="flex min-w-0 flex-1 flex-col gap-0.5">
							<span class="truncate font-medium" translate="no">
								{copy.name || copy.profileId}
							</span>
							<span class="text-sm text-muted-foreground">
								{t("added.phrases.count", {
									count: copy.phrases.length,
								})}
							</span>
						</span>
						<CaretRightIcon class="size-5 text-muted-foreground" />
					</button>
				{/each}
				<p class="px-2 py-4 text-sm text-muted-foreground">
					{phrases.toImport.length === 0
						? t("added.phrases.nothingToImport")
						: t("added.phrases.importNote")}
				</p>
			{:else}
				{#if waiting}
					<Spinner class="mx-auto my-6 size-7" />
				{:else if phrases.failure}
					<ApiErrorDisplay
						error={phrases.failure}
						onRetry={() => void phrases.load()}
					/>
				{:else if none}
					<p class="px-2 py-4 text-muted-foreground">
						{t("added.phrases.empty")}
					</p>
				{/if}
				{@render list({
					...{ rows: account, name: t("added.phrases.onAccount") },
				})}
				{@render list({
					...{ rows: device, name: t("added.phrases.onDevice") },
				})}
				{#if shown === "edit" && account.length > 0}
					<p
						class="px-2 py-4 text-center text-sm text-muted-foreground"
					>
						{t("added.phrases.accountNote")}
					</p>
				{/if}
			{/if}
		</Drawer.Body>
		{#if shown === "write"}
			<Drawer.Footer>
				<Button
					disabled={busy || text.trim() === ""}
					onclick={() => void submit()}
				>
					{t("added.phrases.save")}
				</Button>
			</Drawer.Footer>
		{:else if shown === "list"}
			<Drawer.Footer>
				<Button variant="secondary" onclick={() => write(null)}>
					{t("added.phrases.add")}
				</Button>
				<Button variant="secondary" onclick={() => (shown = "import")}>
					{t("added.phrases.import")}
				</Button>
			</Drawer.Footer>
		{/if}
	</Drawer.Content>
</Drawer.Root>
