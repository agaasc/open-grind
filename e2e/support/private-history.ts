import type { Page } from "@playwright/test";

/** Answers the private history's native commands from memory. */
export async function installPrivateHistoryShim(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const records = new Map<string, string>();
		const code = "0110-ABCD-EFGH-JKMN-PQRS-TVWX";
		let setUp = false;
		let unlocked = false;
		const face = { answers: "yes" as "yes" | "cancelled" | "keyLost" };
		Object.assign(window, { __faceId: face });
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
		const refuse = (kind: string) => Promise.reject(kind);
		const all = () =>
			new TextEncoder().encode(`[${[...records.values()].join(",")}]`)
				.buffer;
		internals.invoke = (cmd, args) => {
			const given = (args ?? {}) as Record<string, string>;
			if (!cmd.startsWith("private_history_")) return others(cmd, args);
			const asksFace = ["set_up", "unlock", "confirm", "code"].some(
				(name) => cmd === `private_history_${name}`,
			);
			if (asksFace && face.answers !== "yes") return refuse(face.answers);
			switch (cmd.slice("private_history_".length)) {
				case "state":
					return Promise.resolve({
						available: true,
						setUp,
						unlocked,
					});
				case "set_up":
					setUp = true;
					unlocked = true;
					return Promise.resolve(code);
				case "unlock":
					unlocked = true;
					return Promise.resolve(all());
				case "recover":
					if (given.code !== code) return refuse("wrongCode");
					face.answers = "yes";
					unlocked = true;
					return Promise.resolve(all());
				case "lock":
					unlocked = false;
					return Promise.resolve(null);
				case "code":
					return Promise.resolve(code);
				case "write":
					if (!unlocked) return refuse("locked");
					records.set(given.record!, given.content!);
					return Promise.resolve(null);
				case "remove":
					records.delete(given.record!);
					return Promise.resolve(null);
				case "media_add":
					return Promise.resolve({
						kind: "photo",
						width: 96,
						height: 96,
					});
				case "erase":
					records.clear();
					setUp = false;
					unlocked = false;
					return Promise.resolve(null);
				default:
					return Promise.resolve(null);
			}
		};
	});
}
