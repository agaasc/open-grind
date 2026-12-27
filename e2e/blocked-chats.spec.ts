import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/blocked-${name}.png` });
}

test("lists the chats of blocked people in the inbox, to read", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: {} });
	await page.addInitScript(() => {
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
		const next = internals.invoke;
		const at = Date.now() - 86_400_000;
		const ids = (profileId: number) => `${profileId}:123456000`;
		const chat = (profileId: number, name: string, text: string) => ({
			account: 123_456_000,
			record: {
				...{ kind: "chat", id: ids(profileId), name, profileId },
				...{ photo: null, lastActivity: at, headAt: at, syncedTo: at },
				...{ olderKey: null, complete: true },
				messages: [
					{ id: "m1", at, mine: false, text },
					...Array.from({ length: 80 }, (_, index) => ({
						...{ id: `o${index}`, at: at - (index + 1) * 60_000 },
						...{ mine: index % 3 === 0, text: `older ${index}` },
					})),
					{ id: "p", at: at - 9e7, mine: false, text: null },
				],
			},
		});
		const profile = (id: number, more: object) => ({
			...{ kind: "profile", id, name: "x", age: 30, photos: [] },
			...{ seenAt: at, ...more },
		});
		const bytes = (value: unknown) =>
			new TextEncoder().encode(JSON.stringify(value)).buffer;
		internals.invoke = (cmd, args) => {
			switch (cmd) {
				case "old_chats_load":
					return Promise.resolve(
						bytes([
							chat(900_001, "Blocker Example", "leave me alone"),
							chat(900_002, "Blocked Example", "one more photo"),
							chat(900_003, "Other Example", "hello"),
						]),
					);
				case "saved_profiles_load":
					return Promise.resolve(
						bytes([
							profile(900_001, { gone: { at, blocked: true } }),
							profile(900_002, { blockedAt: at }),
						]),
					);
				default:
					return next(cmd, args);
			}
		};
	});
	await openGrid(page);
	await page
		.getByRole("link", { name: /^Inbox/ })
		.first()
		.click();
	const list = page.locator('[data-slot="blocked-chats"]');
	const rows = list.locator('[data-slot="profile-item-link"]');
	await page.getByRole("button", { name: "Blocked me" }).click();
	await expect(rows).toHaveCount(1);
	await expect(list).toContainText("Blocker Example");
	await shot(page, "1-them");
	await page.getByRole("button", { name: "I blocked" }).click();
	await expect(rows).toHaveCount(1);
	await expect(list).toContainText("Blocked Example");
	await shot(page, "2-us");
	await rows.first().click();
	await expect(page).toHaveURL(/\/chat\/900002:123456000/);
	const messages = page.locator('[data-slot="message"]');
	await expect(messages.filter({ hasText: "one more photo" })).toBeVisible();
	await expect(page.getByText("Saved on your phone")).toBeVisible();
	await expect(
		page.getByRole("heading", { name: "Blocked Example" }),
	).toBeVisible();
	await expect(page.getByRole("textbox")).toBeDisabled();
	await messages.first().scrollIntoViewIfNeeded();
	await expect.poll(() => messages.count()).toBeGreaterThan(70);
	await messages.last().scrollIntoViewIfNeeded();
	await shot(page, "3-read");
	await page.goBack();
	await page.getByRole("button", { name: "I blocked" }).click();
	await expect(list).toHaveCount(0);
	await expect(
		page.locator('[data-slot="conversation-row"]').first(),
	).toBeVisible();
	expect(uncaught).toEqual([]);
});
