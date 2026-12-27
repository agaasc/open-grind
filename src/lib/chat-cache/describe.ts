import { formatInteger, formatNumber } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import { BYTES_PER_MEGABYTE } from "#lib/util/bytes.ts";
import type { ChatCacheState } from "./chat-cache-state.svelte";

export function describeCacheSize(bytes: number): string {
	const kilobytes = Math.ceil(bytes / 1024);
	if (kilobytes < 100)
		return formatNumber({ value: kilobytes, preset: "sizeKilobytes" });
	const megabytes = bytes / BYTES_PER_MEGABYTE;
	if (megabytes >= 1000)
		return formatNumber({
			value: megabytes / 1024,
			preset: "sizeGigabytes",
		});
	return formatNumber({
		value: megabytes,
		preset: "sizeMegabytes",
	});
}

/** How far it is, by chats or, once those are done, by their profiles. */
export function cacheProgress(cache: ChatCacheState): {
	done: number;
	total: number;
	profiles: boolean;
} {
	const profiles =
		cache.cached === cache.found && cache.profiles < cache.found;
	return {
		done: profiles ? cache.profiles : cache.cached,
		total: cache.found,
		profiles,
	};
}

export function describeCacheProgress(cache: ChatCacheState): string {
	const counts = {
		total: formatInteger(cache.found),
		messages: formatInteger(cache.messageCount),
	};
	if (cache.phase === "done") return t("added.chatCache.complete", counts);
	if (!cache.listed)
		return t("added.chatCache.foundSoFar", { chats: counts.total });
	const { done, profiles } = cacheProgress(cache);
	if (profiles)
		return t("added.chatCache.profiles", {
			done: formatInteger(done),
			total: counts.total,
		});
	return t("added.chatCache.progress", {
		...counts,
		cached: formatInteger(cache.cached),
	});
}
