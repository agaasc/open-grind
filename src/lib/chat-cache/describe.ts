import { formatInteger, formatNumber } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import { BYTES_PER_MEGABYTE } from "#lib/util/bytes.ts";
import type { ChatCacheState } from "./chat-cache-state.svelte";

export function describeCacheSize(bytes: number): string {
	const kilobytes = Math.ceil(bytes / 1024);
	if (kilobytes < 100)
		return formatNumber({ value: kilobytes, preset: "sizeKilobytes" });
	return formatNumber({
		value: bytes / BYTES_PER_MEGABYTE,
		preset: "sizeMegabytes",
	});
}

export function describeCacheProgress(cache: ChatCacheState): string {
	const counts = {
		total: formatInteger(cache.found),
		messages: formatInteger(cache.messageCount),
	};
	if (cache.phase === "done") return t("added.chatCache.complete", counts);
	if (!cache.listed)
		return t("added.chatCache.foundSoFar", { chats: counts.total });
	return t("added.chatCache.progress", {
		...counts,
		cached: formatInteger(cache.cached),
	});
}
