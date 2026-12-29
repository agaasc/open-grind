import { expect, type Page, test } from "@playwright/test";

import { DEMO_CONVERSATION, installTauriShim, openGrid } from "./support/app";
import { installChatCacheShim } from "./support/chat-cache";
import { installPhotoVaultShim } from "./support/photo-vault";
import { installPrivateHistoryShim } from "./support/private-history";

declare const process: { env: Record<string, string | undefined> };

const PEER = 100001;

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/old-${name}.png` });
}

/** Another account on this device, with chats in its cache. */
async function installOldChats(page: Page) {
	await page.addInitScript((peer) => {
		const now = Date.now();
		const messages = Array.from({ length: 400 }, (_, index) => ({
			id: `42:m${index}`,
			at: now - (index + 1) * 5 * 3_600_000,
			mine: index % 2 === 0,
			text: index === 390 ? "the harbour cafe" : `Message ${index}`,
			...(index === 3 && {
				text: null,
				media: { type: "photo", width: 96, height: 96 },
			}),
		}));
		const chat = (id: string, name: string, profileId: number) => ({
			account: 42,
			record: {
				...{ kind: "chat", id, name, profileId, photo: null },
				face: "abc",
				info: {
					at: now,
					profile: {
						...{
							profileId,
							displayName: name,
							age: 34,
							height: 183,
						},
						...{ aboutMe: "Coffee first", sexualPosition: 3 },
					},
				},
				...{ lastActivity: now, messages, headAt: now, syncedTo: now },
				...{ olderKey: null, complete: true },
			},
		});
		const log = { exported: [] as unknown[], imported: [] as unknown[] };
		Object.assign(window, { __old: log, __incoming: "chats" });
		let held: unknown[] = JSON.parse(
			sessionStorage.getItem("held") ?? "[]",
		) as unknown[];
		const all = [
			chat("42:1", "Theo", peer),
			chat("42:2", "Marco", peer + 1),
			{ account: 42, record: { kind: "owner", name: "Alexandros" } },
			{ account: 42, record: { kind: "size", size: 48_000_000 } },
		];
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					convertFileSrc: (path: string) => string;
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		internals.convertFileSrc = (path) =>
			`http://ogmedia.localhost/${encodeURIComponent(path)}`;
		const next = internals.invoke;
		internals.invoke = (cmd, args) => {
			switch (cmd) {
				case "other_accounts":
					return Promise.resolve([
						{
							...{ profileId: 42, lastUsed: now },
							...{ name: "Alexandros", photo: null },
						},
					]);
				case "old_chats_load":
					return Promise.resolve(
						new TextEncoder().encode(JSON.stringify(held)).buffer,
					);
				case "old_chats_take":
					held = all;
					sessionStorage.setItem("held", JSON.stringify(held));
					return Promise.resolve(2);
				case "archive_chats_import":
					log.imported.push(args);
					held = all;
					return Promise.resolve(2);
				case "archive_chats_export":
					log.exported.push(args);
					return Promise.resolve(true);
				case "old_chats_forget":
					held = [];
					return Promise.resolve(null);
				default:
					return next(cmd, args);
			}
		};
	}, PEER);
	await page.route(/ogmedia/, (route) =>
		route.fulfill({
			contentType: "image/svg+xml",
			body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#24476b"/></svg>',
		}),
	);
}

async function openPage(page: Page) {
	await installTauriShim(page, { platform: "ios" });
	await installChatCacheShim(page);
	await installPrivateHistoryShim(page);
	await installOldChats(page);
	await openGrid(page);
	await page.goto("/settings/app/backup");
	await page.locator('a[href="/settings/app/backup/chats"]').click();
	await expect(page.getByText("From this device")).toBeVisible();
	await page.waitForTimeout(700);
}

test("copies the chats of another account, reads and searches them", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await openPage(page);
	await shot(page, "1-empty");
	await page.getByRole("button", { name: "Copy its chats" }).click();
	await expect(page.getByText("2 chats copied")).toBeVisible();
	const kept = page.locator('[data-slot="old-accounts"]');
	await expect(kept).toContainText("Alexandros");
	await shot(page, "2-kept");
	await kept.getByRole("link").click();
	const list = page.locator('[data-slot="old-chats"]');
	await expect(list.getByRole("link")).toHaveCount(2);
	await page.waitForTimeout(500);
	await expect(
		list.locator('img[src*="42-face"]'),
		"the saved profile photo, although Grindr has none now",
	).toHaveCount(2);
	await page.getByRole("searchbox").fill("the");
	await expect(list.getByRole("link")).toHaveCount(1);
	await shot(page, "3-list");
	await list.getByRole("link").click();
	const chat = page.locator('[data-slot="old-chat"]');
	await expect(chat.getByText("Message 0", { exact: true })).toBeInViewport();
	await expect(page.getByText("You can only read this chat")).toHaveCount(1);
	await expect(chat.getByRole("textbox")).toHaveCount(0);
	await shot(page, "4-chat");
	await page.getByRole("button", { name: "Saved profile" }).click();
	const saved = page.locator('[data-slot="saved-profile"]');
	await expect(saved).toContainText("Coffee first");
	await expect(saved).toContainText("34");
	await shot(page, "4b-profile");
	await page.keyboard.press("Escape");
	await expect(saved).toHaveCount(0);
	await chat.getByRole("button", { name: "Photo" }).click();
	await expect(page.locator(".pswp")).toHaveCount(1);
	await page.waitForTimeout(500);
	await page.locator(".pswp__button--close").click();
	await expect(page.locator(".pswp")).toHaveCount(0);

	await page.goto("/chat");
	await page.getByRole("button", { name: "Search", exact: true }).click();
	const search = page.locator('[data-slot="search-panel"]');
	await search.getByRole("tab", { name: "Messages" }).click();
	await search.getByRole("textbox").first().fill("harbour");
	const hits = search.locator('[data-slot="message-hit"]');
	await expect(hits.first()).toContainText("From Alexandros");
	await expect(hits.first().locator('img[src*="42-face"]')).toBeVisible();
	await shot(page, "5-search");
	await hits.first().click();
	await expect(page.getByText("the harbour cafe").last()).toBeInViewport();
	await shot(page, "6-found");
	expect(uncaught).toEqual([]);
});

test("saves chats to a file, imports one, and deletes them", async ({
	page,
}) => {
	await openPage(page);
	await page
		.getByRole("button", { name: /Save this account.s chats/ })
		.click();
	await expect(page.locator('[data-slot="recovery-code"]')).toBeVisible();
	await page.getByRole("button", { name: "I saved it" }).click();
	await page.getByRole("button", { name: "Import a file" }).click();
	const dialog = page.getByRole("alertdialog");
	await expect(dialog).toContainText("Nothing is replaced");
	await shot(page, "7-import");
	await dialog.getByRole("button", { name: "Import" }).click();
	await expect(page.getByText("2 chats imported")).toBeVisible();
	await page.getByRole("button", { name: "Alexandros, options" }).click();
	await page
		.getByRole("menuitem", { name: "Delete from this device" })
		.click();
	await dialog.getByRole("button", { name: "Delete" }).click();
	await expect(page.locator('[data-slot="old-accounts"]')).toHaveCount(0);
	const log = await page.evaluate(
		() =>
			(window as unknown as { __old: { exported: object[] } }).__old
				.exported,
	);
	expect(log).toHaveLength(1);
	expect(log[0]).toMatchObject({ media: true, old: false });
});

test("offers the old messages in a chat with the same person", async ({
	page,
}) => {
	await openPage(page);
	await page.getByRole("button", { name: "Copy its chats" }).click();
	await expect(page.getByText("2 chats copied")).toBeVisible();
	await page.goto(DEMO_CONVERSATION);
	const banner = page.locator('[data-slot="old-chat-banner"]');
	await expect(banner).toContainText("400 messages from your other account");
	await shot(page, "8-banner");
	await banner.getByRole("link", { name: "Read" }).click();
	await expect(page.locator('[data-slot="old-chat"]')).toBeVisible();
	await page.goBack();
	await banner.getByRole("button", { name: "Hide" }).click();
	await expect(banner).toHaveCount(0);
});

test("saves the photos of another account's chats to the vault", async ({
	page,
}) => {
	await openPage(page);
	await installPhotoVaultShim(page);
	await page.getByRole("button", { name: "Copy its chats" }).click();
	await expect(page.getByText("2 chats copied")).toBeVisible();
	await page.goto("/settings/vault");
	await page.getByRole("button", { name: /^Save from chats/ }).click();
	const sheet = page.locator('[data-slot="save-from-chats"]');
	await expect(sheet).toContainText("From your other accounts");
	await sheet.getByRole("button", { name: /Choose$/ }).click();
	const theirs = sheet.locator("li", { hasText: "Alexandros" });
	await expect(theirs).toHaveCount(2);
	await sheet.getByRole("button", { name: "Select none" }).click();
	for (const chat of await theirs.all())
		await chat.getByRole("checkbox").click();
	await theirs.first().scrollIntoViewIfNeeded();
	await shot(page, "v1-choose");
	await sheet.getByRole("button", { name: "Use these 2 chats" }).click();
	await shot(page, "v2-sheet");
	await sheet.getByRole("button", { name: "Save to vault" }).click();
	const done = page.locator('[data-slot="saved-from-chats"]');
	await expect(done.locator("li", { hasText: "Photos" })).toContainText("2");
	await shot(page, "v3-done");
	await done.getByRole("button", { name: "Done" }).click();
});

test("the filter by texts knows the chats of another account", async ({
	page,
}) => {
	await openPage(page);
	await openGrid(page);
	const tiles = page.locator(
		'main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/"]',
	);
	const them = (id: number) =>
		page.locator(
			`main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/${id}"]`,
		);
	const choose = async (name: string) => {
		await page.getByRole("button", { name: "Chats", exact: true }).click();
		const sheet = page.getByRole("dialog", { name: "Chats" });
		await sheet.getByRole("button", { name, exact: true }).click();
		await sheet.getByRole("button", { name: "Apply" }).click();
	};
	await expect(tiles.nth(5)).toBeVisible();
	const href = await tiles.nth(4).getAttribute("href");
	const stranger = Number(href!.split("/")[2]);
	await choose("Have not texted before");
	await expect(them(stranger)).toHaveCount(1);
	// The same, after he turns out to be in a chat of the other account.
	await page.evaluate((profileId) => {
		const held = JSON.stringify([
			{
				account: 42,
				record: {
					...{ kind: "chat", id: "42:9", name: "Theo", profileId },
					...{ photo: null, lastActivity: 1, headAt: 1 },
					...{ syncedTo: 1, olderKey: null, complete: true },
					messages: [
						{ id: "42:n1", at: 2, mine: false, text: "hi" },
						{ id: "42:n0", at: 1, mine: true, text: "hello" },
					],
				},
			},
		]);
		sessionStorage.setItem("held", held);
	}, stranger);
	await openGrid(page);
	await expect(tiles.nth(5)).toBeVisible();
	await choose("Have not texted before");
	await expect(tiles.nth(1)).toBeVisible();
	await expect(them(stranger)).toHaveCount(0);
	await choose("He replied");
	await expect(them(stranger)).toHaveCount(1);
	await shot(page, "f1-replied");
});

test("imports everything into the vault after telling its size", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await openPage(page);
	await installPhotoVaultShim(page);
	await page.getByRole("button", { name: "Copy its chats" }).click();
	await expect(page.getByText("2 chats copied")).toBeVisible();
	await page.goto("/settings/vault");
	const row = page.getByRole("button", { name: /^Import everything/ });
	const saved = () =>
		page.evaluate(
			() =>
				(window as unknown as { __vault: { kept: string[] } }).__vault
					.kept.length,
		);
	await expect(row).toBeVisible();
	await page.waitForTimeout(8000);
	await shot(page, "i1-row");
	await row.click();
	const progress = page.locator('[data-slot="import-all-progress"]');
	await expect(progress).toContainText("nothing is saved yet");
	await page.waitForTimeout(1500);
	await shot(page, "i2-counting");
	const question = page.locator('[data-slot="import-all-question"]');
	await expect(question).toBeVisible({ timeout: 60_000 });
	await expect(page.getByText("Import everything?")).toBeVisible();
	await expect(
		question.locator('[data-slot="import-all-size"]'),
	).toContainText("MB");
	await expect(question.locator('[data-kind="photos"]')).toContainText(
		/[1-9]/,
	);
	await shot(page, "i3-question");
	expect(await saved()).toBe(0);
	await question.getByRole("button", { name: "Not now" }).click();
	await expect(question).toHaveCount(0);
	expect(await saved()).toBe(0);

	await row.click();
	await expect(question).toBeVisible({ timeout: 60_000 });
	await question.getByRole("button", { name: "Import", exact: true }).click();
	await expect(progress).toContainText(/Importing \d+ of \d+/);
	await page.waitForTimeout(1500);
	await shot(page, "i4-importing");
	const done = page.locator('[data-slot="saved-from-chats"]');
	await expect(done).toBeVisible({ timeout: 60_000 });
	await shot(page, "i5-done");
	expect(await saved()).toBeGreaterThan(2);
	await done.getByRole("button", { name: "Done" }).click();
	expect(uncaught).toEqual([]);
});
