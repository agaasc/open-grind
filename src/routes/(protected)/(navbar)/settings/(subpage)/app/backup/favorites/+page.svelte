<script lang="ts">
	import { onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { showErrorToast } from "#lib/api/error-toast.ts";
	import { fileDate } from "#lib/archive/archive.svelte.ts";
	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { incomingFile } from "#lib/archive/incoming.svelte.ts";
	import { type Incoming, nativeArchive } from "#lib/archive/native.ts";
	import RecoveryCodeDialog from "#lib/components/archive/RecoveryCodeDialog.svelte";
	import PersonPhoto from "#lib/components/private-history/PersonPhoto.svelte";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Input } from "#lib/components/ui/input/index.ts";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import { favoritesTransfer as moving } from "#lib/favorites-transfer/favorites-transfer.svelte.ts";
	import {
		favoritesListSchema,
		PER_DAY,
		type StopReason,
	} from "#lib/favorites-transfer/model.ts";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import { PrivateHistoryError } from "#lib/private-history/store.ts";

	const { data }: import("./$types").PageProps = $props();

	const STOPPED = {
		tested: "added.favorites.stopped.tested",
		paused: "added.favorites.stopped.paused",
		refused: "added.favorites.stopped.refused",
		offline: "added.favorites.stopped.offline",
	} as const satisfies Record<StopReason, PlainMessageKey>;

	let busy = $state(false);
	let opening = $state.raw<Incoming | null>(null);
	let typedCode = $state("");
	let code = $state<string | null>(null);
	let confirming = $state(false);

	const transfer = $derived(moving.transfer);
	const list = $derived(transfer.list);
	const counts = $derived(moving.counts);
	const sameAccount = $derived(list?.from === data.ourProfileId);
	const running = $derived(
		transfer.into === data.ourProfileId && transfer.stopped === null,
	);
	const noted = $derived(
		list?.people.filter(({ note, phone }) => note !== "" || phone !== "")
			.length ?? 0,
	);

	async function run(work: () => Promise<void>) {
		if (busy) return;
		busy = true;
		try {
			await work();
		} catch (error) {
			console.error(error);
			if (error instanceof PrivateHistoryError)
				toast.error(describeArchiveError(error));
			else showErrorToast({ label: t("added.favorites.failed"), error });
		} finally {
			busy = false;
		}
	}

	onMount(() => {
		void run(async () => {
			await moving.load();
			const file = incomingFile.take("favorites");
			if (file !== null) opening = file;
		});
	});

	async function open(file: Incoming, typed: string | null) {
		const text = await nativeArchive.openFavorites({
			id: file.id,
			code: typed,
		});
		await moving.take(favoritesListSchema.parse(JSON.parse(text)));
		opening = null;
		typedCode = "";
	}

	const collect = () =>
		run(async () => {
			await moving.collect(data.ourProfileId);
		});

	const save = () =>
		run(async () => {
			if (list === null) return;
			const { ready } = await nativeArchive.state();
			const saved = await nativeArchive.exportFavorites({
				content: JSON.stringify(list),
				name: `Open Grind favorites ${fileDate(list.at)}.ogfavorites`,
			});
			if (!saved) return;
			toast.success(t("added.archive.backup.exported"));
			if (!ready) code = await nativeArchive.code();
		});

	const choose = () =>
		run(async () => {
			const file = await nativeArchive.importFile();
			if (file === null) return;
			if (file.kind !== "favorites")
				throw new PrivateHistoryError("notArchive");
			opening = file;
		});
</script>

{#snippet line(label: string, count: number)}
	{#if count > 0}
		<div class="flex justify-between gap-3">
			<span>{label}</span>
			<span class="font-medium">{formatInteger(count)}</span>
		</div>
	{/if}
{/snippet}

{#if list === null}
	<section class="flex flex-col gap-4 rounded-2xl border p-5">
		<h2 class="text-lg font-semibold">
			{t("added.favorites.intro.title")}
		</h2>
		<ol
			class="flex list-decimal flex-col gap-1 ps-5 text-sm text-muted-foreground"
		>
			<li>{t("added.favorites.intro.step1")}</li>
			<li>{t("added.favorites.intro.step2")}</li>
			<li>{t("added.favorites.intro.step3")}</li>
		</ol>
		<Button size="lg" disabled={busy || !moving.loaded} onclick={collect}>
			{#if moving.listing}<Spinner />{/if}
			{moving.listing
				? t("added.favorites.listing", {
						total: formatInteger(moving.found),
					})
				: t("added.favorites.list")}
		</Button>
		<Button size="lg" variant="secondary" disabled={busy} onclick={choose}>
			{t("added.favorites.fromFile")}
		</Button>
	</section>
{:else}
	<section class="flex flex-col gap-4 rounded-2xl border p-5">
		<div class="flex flex-col gap-1">
			<h2 class="text-lg font-semibold">
				{t("added.favorites.count", { count: list.people.length })}
			</h2>
			<p class="text-sm text-muted-foreground">
				{t("added.favorites.about", {
					date: formatDate({
						date: list.at,
						preset: "dayMonthYear",
					}),
					noted: formatInteger(noted),
				})}
			</p>
		</div>
		{#if sameAccount}
			<p class="text-sm">{t("added.favorites.next")}</p>
			<Button size="lg" disabled={busy} onclick={collect}>
				{#if moving.listing}<Spinner />{/if}
				{moving.listing
					? t("added.favorites.listing", {
							total: formatInteger(moving.found),
						})
					: t("added.favorites.again")}
			</Button>
		{:else if transfer.into !== data.ourProfileId}
			<p class="text-sm">{t("added.favorites.explain")}</p>
			<Button
				size="lg"
				disabled={busy}
				aria-busy={busy}
				onclick={() => run(() => moving.start(data.ourProfileId))}
			>
				{#if busy}<Spinner />{/if}
				{moving.listing
					? t("added.favorites.checking", {
							total: formatInteger(moving.found),
						})
					: t("added.favorites.start")}
			</Button>
		{:else}
			<Progress
				value={list.people.length - moving.left}
				max={list.people.length}
				aria-label={t("added.favorites.progress")}
			/>
			<p class="text-sm font-medium" role="status">
				{#if moving.left === 0 && counts.waiting === 0}
					{t("added.favorites.finished")}
				{:else if transfer.stopped !== null}
					{t(STOPPED[transfer.stopped])}
				{:else if moving.dayFull}
					{t("added.favorites.dayFull", {
						most: formatInteger(PER_DAY),
					})}
				{:else}
					{t("added.favorites.running")}
				{/if}
			</p>
			<div class="flex flex-col gap-1 text-sm">
				{@render line(t("added.favorites.added"), counts.added)}
				{@render line(t("added.favorites.already"), counts.already)}
				{@render line(t("added.favorites.waiting"), counts.waiting)}
				{@render line(t("added.favorites.gone"), counts.failed)}
				{@render line(t("added.favorites.left"), moving.left)}
			</div>
			{#if moving.left > 0 || counts.waiting > 0}
				<Button
					size="lg"
					variant={running ? "secondary" : "default"}
					disabled={busy}
					onclick={() =>
						run(() =>
							running
								? moving.pause()
								: moving.start(data.ourProfileId),
						)}
				>
					{running
						? t("added.favorites.pause")
						: t("added.favorites.continue")}
				</Button>
			{/if}
		{/if}
		<Button variant="secondary" disabled={busy} onclick={save}>
			{t("added.favorites.save")}
		</Button>
		<Button
			variant="ghost"
			disabled={busy}
			onclick={() => (confirming = true)}
		>
			{t("added.favorites.clear")}
		</Button>
	</section>
	{#if moving.waiting.length > 0 && transfer.into === data.ourProfileId}
		<section class="flex flex-col gap-2">
			<h2 class="px-1 text-sm font-medium">
				{t("added.favorites.waiting")}
			</h2>
			<p class="px-1 text-sm text-muted-foreground">
				{t("added.favorites.waitingExplain")}
			</p>
			<ul class="flex flex-col">
				{#each moving.waiting as person (person.id)}
					<li class="border-b last:border-b-0">
						<a
							href="/profile/{person.id}"
							class="flex items-center gap-3 py-2"
						>
							<PersonPhoto
								name={person.name}
								photo={person.photo}
							/>
							<span class="flex min-w-0 flex-col" translate="no">
								<span class="truncate font-medium">
									{person.name ||
										t("added.private.with.unnamed")}
								</span>
								<span
									class="truncate text-sm text-muted-foreground"
								>
									{[person.phone, person.note]
										.filter((part) => part !== "")
										.join(", ")}
								</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/if}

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
				{t("added.favorites.fromFile")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{list === null
					? t("added.favorites.fileDescription")
					: t("added.favorites.fileReplaces")}
				{#if opening?.own === false}
					{t("added.favorites.codeNeeded")}
				{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#if opening?.own === false}
			<Input
				bind:value={typedCode}
				aria-label={t("added.archive.restore.code")}
				placeholder={t("added.archive.restore.code")}
				autocapitalize="characters"
				autocomplete="off"
				spellcheck={false}
			/>
		{/if}
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<Button
				disabled={busy ||
					(opening?.own === false && typedCode.trim() === "")}
				onclick={() =>
					run(async () => {
						if (opening !== null)
							await open(opening, opening.own ? null : typedCode);
					})}
			>
				{t("added.favorites.open")}
			</Button>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>

<AlertDialog.Root bind:open={confirming}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.favorites.clearDialog.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.favorites.clearDialog.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action
				variant="destructive"
				onclick={() => {
					confirming = false;
					void run(() => moving.clear());
				}}
			>
				{t("common.actions.delete")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
