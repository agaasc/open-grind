<script lang="ts">
	import { showErrorToast } from "#lib/api/error-toast.ts";
	import {
		preferencesLoaded,
		preferencesSnapshot,
		setPreferences,
	} from "#lib/app-data/preferences.svelte.ts";
	import {
		chatCache,
		chatCacheEnabled,
		clearChatCache,
		pauseChatCache,
		saveChatMedia,
	} from "#lib/chat-cache/chat-cache.svelte.ts";
	import {
		cacheProgress,
		describeCacheProgress,
		describeCacheSize,
	} from "#lib/chat-cache/describe.ts";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.ts";
	import { Button } from "#lib/components/ui/button/index.ts";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import SwitchField from "#lib/components/ui/switch-field/SwitchField.svelte";
	import { formatDate, formatInteger } from "#lib/i18n/format.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import { formatTimeRelativeCustom } from "#lib/util/format-time.ts";
	import { getNow } from "#lib/util/now.ts";
	import type { ChatCachePhase } from "#lib/chat-cache/chat-cache-state.svelte.ts";

	const TITLES: Record<ChatCachePhase | "off", PlainMessageKey> = {
		opening: "added.chatCache.phase.opening",
		finding: "added.chatCache.phase.finding",
		caching: "added.chatCache.phase.caching",
		profiles: "added.chatCache.phase.profiles",
		waiting: "added.chatCache.phase.waiting",
		paused: "added.chatCache.phase.paused",
		done: "added.chatCache.phase.done",
		off: "added.chatCache.phase.off",
	};
	const NOTES: Record<ChatCachePhase | "off", PlainMessageKey> = {
		opening: "added.chatCache.note.opening",
		finding: "added.chatCache.note.finding",
		caching: "added.chatCache.note.caching",
		profiles: "added.chatCache.note.profiles",
		waiting: "added.chatCache.note.waiting",
		paused: "added.chatCache.note.paused",
		done: "added.chatCache.note.done",
		off: "added.chatCache.note.off",
	};

	const on = $derived(chatCacheEnabled());
	const cache = $derived(chatCache());
	const phase = $derived(cache?.phase ?? "off");
	const percent = $derived.by(() => {
		if (!cache?.listed || cache.found === 0) return null;
		// Never 100% while something is still missing.
		const { done, total } = cacheProgress(cache);
		return cache.phase === "done" ? 100 : Math.floor((done / total) * 100);
	});
	const facts = $derived.by(() => {
		if (cache === null) return [];
		void getNow();
		const none = t("added.chatCache.facts.none");
		return [
			{
				name: t("added.chatCache.facts.size"),
				value:
					cache.sizeBytes === null
						? none
						: describeCacheSize(cache.sizeBytes),
			},
			{
				name: t("added.chatCache.facts.oldest"),
				value:
					cache.oldestAt === null
						? none
						: formatDate({
								date: new Date(cache.oldestAt),
								preset: "monthDayYear",
							}),
			},
			{
				name: t("added.chatCache.facts.updated"),
				value:
					cache.updatedAt === null
						? none
						: formatTimeRelativeCustom(cache.updatedAt),
			},
		];
	});

	let confirmingClear = $state(false);

	function saving(change: Promise<void>) {
		change.catch((error: unknown) =>
			showErrorToast({
				label: t("settings.setting.errors.saveFailed"),
				error,
			}),
		);
	}

	function clear() {
		confirmingClear = false;
		clearChatCache().catch((error: unknown) =>
			showErrorToast({
				label: t("added.chatCache.errors.clearFailed"),
				error,
			}),
		);
	}
</script>

<section
	data-slot="chat-cache-progress"
	class="flex flex-col gap-3 rounded-2xl border p-5"
>
	<div class="flex items-baseline justify-between gap-3">
		<h2 class="text-lg font-semibold" aria-live="polite">
			{t(TITLES[phase])}
		</h2>
		{#if percent !== null}
			<span class="text-lg font-semibold text-primary">
				{t("added.chatCache.percent", {
					percent: formatInteger(percent),
				})}
			</span>
		{/if}
	</div>
	{#if cache}
		{#if cache.listed || cache.phase !== "finding"}
			<Progress
				aria-label={t("added.chatCache.a11y.progress")}
				value={!cache.listed
					? 0
					: cache.phase === "done"
						? cache.found
						: cacheProgress(cache).done}
				max={cache.listed ? cache.found : 1}
				class="h-2.5"
			/>
		{:else}
			<div
				class="h-2.5 overflow-hidden rounded-full bg-primary/20"
				role="progressbar"
				aria-label={t("added.chatCache.a11y.progress")}
			>
				<div
					class="h-full w-1/3 animate-pulse rounded-full bg-primary"
				></div>
			</div>
		{/if}
		<p>{describeCacheProgress(cache)}</p>
	{/if}
	<p class="text-sm text-muted-foreground">{t(NOTES[phase])}</p>
	{#if cache && cache.phase !== "done" && cache.phase !== "opening"}
		<Button
			variant="secondary"
			size="lg"
			onclick={() => saving(pauseChatCache(cache.phase !== "paused"))}
		>
			{cache.phase === "paused"
				? t("added.chatCache.actions.resume")
				: t("added.chatCache.actions.pause")}
		</Button>
	{/if}
</section>

{#if facts.length > 0}
	<dl class="flex flex-col gap-4 rounded-2xl border p-5 text-sm">
		{#each facts as { name, value } (name)}
			<div class="flex justify-between gap-3">
				<dt class="text-muted-foreground">{name}</dt>
				<dd class="font-medium">{value}</dd>
			</div>
		{/each}
	</dl>
{/if}

<SwitchField
	title={t("added.chatCache.enabled.title")}
	description={t("added.chatCache.enabled.description")}
	disabled={!preferencesLoaded()}
	bind:checked={
		() => on,
		(checked: boolean) =>
			saving(setPreferences({ chatCacheEnabled: checked }))
	}
/>

{#if on}
	<SwitchField
		title={t("added.chatCache.media.title")}
		description={t("added.chatCache.media.description")}
		disabled={!preferencesLoaded()}
		bind:checked={
			() => preferencesSnapshot().chatCacheMedia,
			(checked: boolean) => saving(saveChatMedia(checked))
		}
	/>
{/if}

{#if cache && (cache.sizeBytes ?? 0) > 0}
	<Button
		variant="destructive"
		size="lg"
		onclick={() => (confirmingClear = true)}
	>
		{t("added.chatCache.actions.clear")}
	</Button>
{/if}

<AlertDialog.Root bind:open={confirmingClear}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>
				{t("added.chatCache.clearDialog.title")}
			</AlertDialog.Title>
			<AlertDialog.Description>
				{t("added.chatCache.clearDialog.description")}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t("common.actions.cancel")}</AlertDialog.Cancel
			>
			<AlertDialog.Action variant="destructive" onclick={clear}>
				{t("added.chatCache.actions.clear")}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
