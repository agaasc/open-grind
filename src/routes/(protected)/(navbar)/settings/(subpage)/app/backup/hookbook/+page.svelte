<script lang="ts">
	import { goto } from "$app/navigation";
	import { onDestroy, onMount } from "svelte";
	import { toast } from "svelte-sonner";

	import { getFavoriteNotes } from "#lib/api/users/favorites.ts";
	import { describeArchiveError } from "#lib/archive/describe.ts";
	import { incomingFile } from "#lib/archive/incoming.svelte.ts";
	import { nativeArchive } from "#lib/archive/native.ts";
	import RecoveryCodeDialog from "#lib/components/archive/RecoveryCodeDialog.svelte";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import Spinner from "#lib/components/ui/spinner/spinner.svelte";
	import {
		convert,
		linksByPhone,
		settingsWith,
	} from "#lib/hookbook/convert.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { t } from "#lib/i18n/index.ts";
	import { whileWorking } from "#lib/keep-alive/keep-alive.svelte.ts";
	import { inbox, meetsLock, meetsTab } from "#lib/meets/meets.svelte.ts";
	import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
	import type { Hookbook } from "#lib/hookbook/model.ts";

	let busy = $state(false);
	let fileId: string | null = null;
	let hookbook = $state.raw<Hookbook | null>(null);
	let links = $state.raw(new Map<string, number>());
	let mediaDone = $state<number | null>(null);
	let failedMedia = $state(0);
	let finished = $state(false);
	let code = $state<string | null>(null);

	const settings = $derived(
		hookbook === null
			? null
			: settingsWith(privateHistory.settings, hookbook),
	);
	const converted = $derived(
		hookbook === null || settings === null
			? null
			: convert({ hookbook, settings, links, now: Date.now() }),
	);
	const newPeople = $derived(
		converted?.people.filter(
			({ id }) => privateHistory.personById(id) === null,
		).length ?? 0,
	);
	const knownMeetings = $derived(
		new Set(privateHistory.meetings.map(({ id }) => id)),
	);
	const newMeetings = $derived(
		converted?.meetings.filter(({ id }) => !knownMeetings.has(id)).length ??
			0,
	);
	const missingMedia = $derived(
		converted?.media.filter(
			({ personId, mediaId }) =>
				!privateHistory
					.personById(personId)
					?.media.some(({ id }) => id === mediaId),
		) ?? [],
	);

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

	onMount(() => {
		const file = incomingFile.take("hookbook");
		if (file === null) {
			void goto("/settings/app/backup", { replaceState: true });
			return;
		}
		fileId = file.id;
		void run(async () => {
			await privateHistory.check();
			hookbook = await nativeArchive.readHookbook(file.id);
			// Without a connection it simply links nobody.
			const notes = await getFavoriteNotes().catch(() => []);
			links = linksByPhone(
				hookbook,
				notes.map((note) => ({
					id: note.counterpartyId,
					phone: note.phoneNumber,
				})),
			);
		});
	});

	// The copy of the file is not encrypted, so it goes with the screen.
	onDestroy(() => {
		if (fileId !== null)
			nativeArchive
				.discard(fileId)
				.catch((error: unknown) => console.error(error));
	});

	const openHistory = () =>
		run(async () => {
			if (privateHistory.phase === "new")
				code = await privateHistory.setUp();
			else await privateHistory.show();
		});

	const importAll = () =>
		whileWorking("added.hookbook.title", () => run(importFile));

	async function importFile() {
		if (converted === null || settings === null || fileId === null) return;
		const id = fileId;
		const { people, meetings } = converted;
		const media = missingMedia;
		mediaDone = 0;
		failedMedia = 0;
		await privateHistory.updateSettings(settings);
		await privateHistory.addRecords({ people, meetings });
		for (const { personId, mediaId, asset } of media) {
			if (!privateHistory.open) return;
			try {
				await privateHistory.keepMedia({
					personId,
					id: mediaId,
					seal: () =>
						nativeArchive.addHookbookMedia({
							...{ id, asset, media: mediaId },
						}),
				});
			} catch (error) {
				console.error(error);
				failedMedia += 1;
			}
			mediaDone += 1;
		}
		await privateHistory.joinDoubles();
		finished = true;
		toast.success(t("added.hookbook.done"));
	}
</script>

<section class="flex flex-col gap-4 rounded-2xl border p-5">
	{#if hookbook === null}
		<p class="flex items-center gap-2">
			{#if busy}<Spinner />{t("added.hookbook.read")}{/if}
		</p>
	{:else if !privateHistory.open}
		<p>{t("added.hookbook.locked")}</p>
		<Button size="lg" disabled={busy} onclick={openHistory}>
			{t("added.hookbook.open")}
		</Button>
	{:else}
		<p class="font-medium">
			{t("added.hookbook.found", {
				meetings: formatInteger(hookbook.activities.length),
				people: formatInteger(hookbook.partners.length),
				media: formatInteger(converted?.media.length ?? 0),
			})}
		</p>
		{#if finished}
			{#if failedMedia > 0}
				<p class="text-sm text-destructive">
					{t("added.hookbook.failedMedia", { count: failedMedia })}
				</p>
			{/if}
			<p class="text-sm">{t("added.hookbook.delete")}</p>
			<Button
				size="lg"
				href="/chat"
				onclick={() => {
					meetsLock.alreadyAsked();
					inbox.page = "meets";
					meetsTab.part = "met";
				}}
			>
				{t("added.hookbook.show")}
			</Button>
		{:else if busy && mediaDone !== null}
			<Progress
				value={mediaDone}
				max={Math.max(mediaDone + missingMedia.length, 1)}
				aria-label={t("added.hookbook.title")}
			/>
			<p class="text-sm" role="status">
				{t("added.hookbook.importing", {
					done: formatInteger(mediaDone),
					total: formatInteger(mediaDone + missingMedia.length),
				})}
			</p>
		{:else}
			<p class="text-sm">
				{newPeople + newMeetings === 0
					? t("added.hookbook.nothingNew")
					: t("added.hookbook.new", {
							people: formatInteger(newPeople),
							meetings: formatInteger(newMeetings),
						})}
			</p>
			<p class="text-sm text-muted-foreground">
				{#if links.size > 0}
					{t("added.hookbook.linked", { count: links.size })}
				{/if}
				{t("added.hookbook.later")}
				{t("added.hookbook.together")}
			</p>
			{#if hookbook.missingMedia > 0}
				<p class="rounded-xl bg-orange-950 p-3 text-sm text-orange-200">
					{t("added.hookbook.missing", {
						total: formatInteger(hookbook.missingMedia),
					})}
				</p>
			{/if}
			<Button
				size="lg"
				disabled={busy ||
					newPeople + newMeetings + missingMedia.length === 0}
				onclick={importAll}
			>
				{t("added.hookbook.import")}
			</Button>
		{/if}
	{/if}
</section>

<RecoveryCodeDialog
	bind:code
	description={t("added.private.code.description")}
	onsaved={() =>
		void privateHistory
			.updateSettings({ codeSavedAt: Date.now() })
			.catch((error: unknown) => console.error(error))}
/>
