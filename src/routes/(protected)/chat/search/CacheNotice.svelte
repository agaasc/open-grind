<script lang="ts">
	import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
	import { Progress } from "#lib/components/ui/progress/index.ts";
	import { formatInteger } from "#lib/i18n/format.ts";
	import { type PlainMessageKey, t } from "#lib/i18n/index.ts";
	import type { ChatCachePhase } from "#lib/chat-cache/chat-cache-state.svelte.ts";

	const cache = $derived(chatCache());

	const notices: Record<Exclude<ChatCachePhase, "done">, PlainMessageKey> = {
		opening: "added.search.cache.opening",
		finding: "added.search.cache.finding",
		profiles: "added.search.cache.caching",
		caching: "added.search.cache.caching",
		waiting: "added.search.cache.waiting",
		paused: "added.search.cache.paused",
	};

	// Looking for new chats after everything was cached is no news to anyone.
	const complete = $derived(
		cache !== null &&
			(cache.phase === "done" ||
				(cache.phase !== "opening" &&
					cache.listed &&
					cache.cached === cache.found)),
	);
	const notice = $derived.by((): PlainMessageKey | null => {
		if (cache === null) return "added.search.cache.off";
		if (complete || cache.phase === "done") return null;
		return notices[cache.phase];
	});
</script>

{#if notice !== null}
	<a
		href="/settings/app/chat-cache"
		data-slot="search-cache-notice"
		class="flex flex-col gap-2 rounded-2xl bg-card px-3.5 pt-2.5 pb-3 text-xs"
	>
		<span class="flex justify-between gap-3">
			<span class="font-medium">{t(notice)}</span>
			{#if cache?.listed}
				<span class="shrink-0 text-muted-foreground">
					{t("added.search.cache.progress", {
						cached: formatInteger(cache.cached),
						total: formatInteger(cache.found),
					})}
				</span>
			{/if}
		</span>
		{#if cache?.listed}
			<Progress value={cache.cached} max={cache.found} class="h-1.5" />
		{/if}
	</a>
{/if}
