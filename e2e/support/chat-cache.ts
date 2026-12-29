import type { Page } from "@playwright/test";

/** Answers the chat cache's native commands from memory. */
export async function installChatCacheShim(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const records = new Map<string, string>(
			JSON.parse(sessionStorage.getItem("chats") ?? "[]") as [
				string,
				string,
			][],
		);
		// What the event plugin puts on the page, for when listeners stop.
		Object.assign(window, {
			__TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener() {} },
		});
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		const others = internals.invoke;
		internals.invoke = (cmd, args) => {
			const { record = "", content = "" } = (args ?? {}) as {
				record?: string;
				content?: string;
			};
			switch (cmd) {
				case "chat_cache_load":
					return Promise.resolve(
						new TextEncoder().encode(
							`[${[...records.values()].join(",")}]`,
						).buffer,
					);
				case "chat_cache_write":
					records.set(record, content);
					return Promise.resolve(null);
				case "chat_cache_remove":
					records.delete(record);
					return Promise.resolve(null);
				case "chat_cache_size":
					return Promise.resolve(
						[...records.values()].join("").length,
					);
				case "chat_cache_clear":
					records.clear();
					return Promise.resolve(null);
				default:
					return others(cmd, args);
			}
		};
	});
}
