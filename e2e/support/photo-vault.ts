import type { Page } from "@playwright/test";

/** Answers the photo vault's native commands from memory. */
export async function installPhotoVaultShim(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const records = new Map<string, string>();
		const log = {
			refuse: null as string | null,
			refuseLook: false,
			looks: 0,
			letOut: [] as unknown[],
			kept: [] as string[],
			photos: [] as string[],
		};
		Object.assign(window, { __vault: log });
		let unlocked = false;
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					convertFileSrc: (path: string) => string;
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		internals.convertFileSrc = (path) => `http://ogmedia.localhost/${path}`;
		const others = internals.invoke;
		internals.invoke = (cmd, args) => {
			const given = (args ?? {}) as {
				record: string;
				content: string;
				url: string;
				video: boolean;
				items: { record: string }[];
			};
			if (!cmd.startsWith("photo_vault_")) return others(cmd, args);
			switch (cmd.slice("photo_vault_".length)) {
				case "open":
					if (log.refuse) return Promise.reject(log.refuse);
					unlocked = true;
					return Promise.resolve(
						new TextEncoder().encode(
							`[${[...records.values()].join(",")}]`,
						).buffer,
					);
				case "look":
					log.looks += 1;
					return log.refuseLook
						? Promise.reject("cancelled")
						: Promise.resolve(null);
				case "lock":
					unlocked = false;
					return Promise.resolve(null);
				case "keep":
					if (!unlocked) return Promise.reject("locked");
					log.kept.push(given.url);
					return new Promise((resolve) =>
						setTimeout(
							() =>
								resolve({
									...{
										kind: given.video ? "video" : "photo",
									},
									...{
										width: 96,
										height: 96,
										size: 2_400_000,
									},
								}),
							60,
						),
					);
				case "keep_file":
					return Promise.resolve({
						...{ kind: "photo", width: 96, height: 96 },
						size: 1_200_000,
					});
				case "room": {
					const { items } = args as { items: unknown[] };
					return Promise.resolve({
						sizes: items.map(() => 2_400_000),
						free: 48_000_000_000,
					});
				}
				case "photo": {
					if (!unlocked) return Promise.reject("locked");
					const canvas = document.createElement("canvas");
					canvas.width = 300;
					canvas.height = 500;
					const context = canvas.getContext("2d")!;
					context.fillStyle = "#246";
					context.fillRect(0, 0, 300, 500);
					context.fillStyle = "#fc0";
					context.fillRect(100, 60, 100, 100);
					return new Promise((resolve) =>
						canvas.toBlob((blob) => resolve(blob!.arrayBuffer())),
					);
				}
				case "save_photo":
					log.photos.push(given.url);
					return Promise.resolve(null);
				case "write":
					records.set(given.record, given.content);
					return Promise.resolve(null);
				case "remove":
					for (const { record } of given.items)
						records.delete(record);
					return Promise.resolve(null);
				case "let_out":
					log.letOut.push(args);
					return Promise.resolve(true);
				default:
					return Promise.resolve(null);
			}
		};
	});
}
