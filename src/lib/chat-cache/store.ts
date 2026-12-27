import { invoke } from "@tauri-apps/api/core";

import { type KeptChat, keptChatSchema } from "./kept";
import { type CachedChat, cacheRecordSchema, type CacheState } from "./model";

const STATE_RECORD = "state";

export type LoadedCache = { chats: CachedChat[]; state: CacheState | null };

export type ChatCacheStore = {
	load(): Promise<LoadedCache>;
	saveChat(chat: CachedChat): Promise<void>;
	saveState(state: CacheState): Promise<void>;
	removeChat(id: string): Promise<void>;
	/** Fetches it from Grindr and seals it, once. */
	keepMedia(options: {
		id: string;
		url: string;
		video: boolean;
	}): Promise<void>;
	removeMedia(ids: string[]): Promise<void>;
	/** A chat of this account that a backup brought to this device. */
	kept(options: { id: string; media: boolean }): Promise<KeptChat | null>;
	size(): Promise<number>;
	clear(): Promise<void>;
};

export function nativeChatCacheStore(account: number): ChatCacheStore {
	const write = ({ record, content }: { record: string; content: unknown }) =>
		invoke<void>("chat_cache_write", {
			account,
			record,
			content: JSON.stringify(content),
		});
	return {
		async load() {
			const bytes = await invoke<ArrayBuffer | number[]>(
				"chat_cache_load",
				{ account },
			);
			return readRecords(
				JSON.parse(new TextDecoder().decode(new Uint8Array(bytes))),
			);
		},
		saveChat: (chat) => write({ record: chat.id, content: chat }),
		saveState: (state) => write({ record: STATE_RECORD, content: state }),
		removeChat: (id) =>
			invoke<void>("chat_cache_remove", { account, record: id }),
		keepMedia: async (options) => {
			await invoke("chat_media_keep", { account, ...options });
		},
		removeMedia: (ids) =>
			invoke<void>("chat_media_remove", { account, ids }),
		kept: async ({ id, media }) => {
			const kept = await invoke("old_chats_hand_over", {
				...{ account, chat: id, media },
			});
			return keptChatSchema.nullable().parse(kept);
		},
		size: () => invoke<number>("chat_cache_size", { account }),
		clear: () => invoke<void>("chat_cache_clear", { account }),
	};
}

export function readRecords(records: unknown): LoadedCache {
	const loaded: LoadedCache = { chats: [], state: null };
	if (!Array.isArray(records)) return loaded;
	for (const record of records) {
		const parsed = cacheRecordSchema.safeParse(record);
		if (!parsed.success) continue;
		if (parsed.data.kind === "chat") loaded.chats.push(parsed.data);
		else loaded.state = parsed.data;
	}
	return loaded;
}
