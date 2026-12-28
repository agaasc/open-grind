import { expect, type Page, test } from "@playwright/test";

import { DEMO_CONVERSATION, installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";
import { installPrivateHistoryShim } from "./support/private-history";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/said-${name}.png` });
}

const main = (page: Page) => page.locator("main:not([inert])");

/** Without loading the app anew. */
const go = (page: Page, path: string) =>
	page.evaluate((href) => {
		const link = document.createElement("a");
		link.href = href;
		document.body.append(link);
		link.click();
		link.remove();
	}, path);

type Line = string | [string];

/** Chats of another account, all invented. Newest first. */
async function installChats(page: Page, theo: Line[]) {
	await page.addInitScript((his: (string | [string])[]) => {
		const now = Date.now();
		const chat = (
			profileId: number,
			name: string,
			texts: (string | [string])[],
		) => ({
			account: 42,
			record: {
				...{ kind: "chat", id: `42:${profileId}`, name, profileId },
				...{ photo: null, lastActivity: now, headAt: now },
				...{ syncedTo: now, olderKey: null, complete: true },
				messages: texts.map((text, index) => ({
					id: `${profileId}:${index}`,
					at: now - 60_000 - index * 60_000,
					mine: Array.isArray(text),
					text: Array.isArray(text) ? text[0] : text,
				})),
			},
		});
		const chats = [
			chat(100001, "Theo", his),
			chat(7, "Marco", ["Top here, only safe", ["Role?"]]),
			chat(8, "Alex", ["Kissing and cuddling", ["What are you into?"]]),
			chat(9, "Sam", ["Sure, see you at 8"]),
			chat(10, "Leo", ["I live alone", ["Do you host?"]]),
		];
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		const next = internals.invoke;
		Object.assign(window, {
			__TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener() {} },
		});
		internals.invoke = (cmd, args) =>
			cmd === "old_chats_load"
				? Promise.resolve(
						new TextEncoder().encode(JSON.stringify(chats)).buffer,
					)
				: next(cmd, args);
	}, theo);
}

const THEO: Line[] = [
	["Perfect, me too"],
	"On prep too",
	"Πόδια και μασχάλες",
	["What are you into?"],
	"Vers, more bottom lately",
	["Role?"],
];

test("offers in the chat what he told, and adds what is chosen", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await installChats(page, THEO);
	await openGrid(page);
	await page.goto(DEMO_CONVERSATION);
	const card = main(page).locator('[data-slot="chat-suggestions"]');
	await expect(card).toContainText("feet");
	await expect(card).toContainText("pits");
	await expect(card).not.toContainText("PrEP");
	await main(page).getByRole("button", { name: "Hide" }).first().click();
	await shot(page, "1-card");
	await card.getByRole("button", { name: "Choose" }).click();
	const sheet = page.getByRole("dialog");
	await expect(sheet).toContainText("told you");
	await expect(sheet).toContainText("You asked: “Role?”");
	await expect(sheet).toContainText("He wrote: “Vers, more bottom lately”");
	await expect(
		sheet.getByRole("checkbox", { name: /PrEP/ }).first(),
	).not.toBeChecked();
	await shot(page, "2-sheet");
	await sheet.getByRole("checkbox", { name: /pits/ }).click();
	await sheet.getByRole("button", { name: /^Add/ }).click();
	await expect(sheet).toHaveCount(0);
	await expect(card).toContainText("pits");
	await expect(card).not.toContainText("feet");
	await card.getByRole("button", { name: "Choose" }).click();
	await sheet.getByRole("button", { name: /None of these/ }).click();
	await expect(card).toHaveCount(0);
	await go(page, "/profile/100001");
	await expect(
		main(page).getByText("feet", { exact: true }).first(),
	).toBeVisible();
	await expect(main(page).getByText("pits", { exact: true })).toHaveCount(0);
	expect(uncaught).toEqual([]);
});

test("asks before it changes what we saved", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installChats(page, ["I'm only bottom now"]);
	await seedPreferences(page, {
		preferences: {
			details: {
				"100001": {
					given: { sexualPosition: 4 },
					at: { sexualPosition: 1 },
					...{ declined: [], name: null, photo: null },
				},
			},
		},
	});
	await openGrid(page);
	await page.goto("/profile/100001");
	const card = main(page).locator('[data-slot="chat-change"]');
	await expect(card).toContainText("Change Vers Bottom to Bottom?");
	await expect(card).toContainText("I'm only bottom now");
	await card.scrollIntoViewIfNeeded();
	await shot(page, "3-change");
	await card.getByRole("button", { name: "Change" }).click();
	await expect(card).toHaveCount(0);
	await expect(main(page).getByText("Bottom", { exact: true })).toBeVisible();
});

test("reads all chats and adds for everyone", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installChats(page, THEO);
	await openGrid(page);
	await page.goto("/settings/app");
	await main(page)
		.getByRole("link", { name: /Details from Chats/ })
		.click();
	await expect(
		page.locator("nav h1").filter({ hasText: "Details from Chats" }),
	).toBeVisible();
	await expect(main(page)).toHaveCount(1);
	await expect(main(page)).toContainText("4 people");
	await expect(main(page)).toContainText("chats read, all accounts");
	await expect(main(page)).toContainText("On PrEP");
	await expect(main(page)).toContainText("His place");
	await expect(main(page)).not.toContainText("Sam");
	await shot(page, "4-everyone");
	await main(page).getByRole("button", { name: "What Marco wrote" }).click();
	const sheet = page.getByRole("dialog");
	await expect(sheet).toContainText("Top here, only safe");
	await shot(page, "5-one");
	await page.keyboard.press("Escape");
	await main(page).getByRole("button", { name: "Add for Alex" }).click();
	await expect(main(page)).toContainText("3 people");
	await main(page)
		.getByRole("button", { name: "Add all", exact: true })
		.click();
	// What he said of his health is left for a look.
	await expect(main(page)).toContainText("1 person");
	await expect(main(page)).toContainText("PrEP");
	await main(page)
		.getByRole("switch", { name: /Suggest from new messages/ })
		.click();
	await go(page, DEMO_CONVERSATION);
	await expect(
		main(page).locator('[data-slot="old-chat-banner"]'),
	).toBeVisible();
	await expect(
		main(page).locator('[data-slot="chat-suggestions"]'),
	).toHaveCount(0);
});

test("offers the status after a no, only while the journal is open", async ({
	page,
}) => {
	await installTauriShim(page, { platform: "ios" });
	await installPrivateHistoryShim(page);
	await installChats(page, [["No worries"], "Sorry, you're not my type"]);
	await openGrid(page);
	await go(page, DEMO_CONVERSATION);
	const banner = main(page).locator('[data-slot="old-chat-banner"]');
	const card = main(page).locator('[data-slot="chat-suggestions"]');
	await expect(banner).toBeVisible();
	await page.waitForTimeout(1500);
	await expect(card).toHaveCount(0);

	await go(page, "/settings/app");
	const title = page.locator("nav h1");
	await expect(title.filter({ hasText: "App Settings" })).toBeVisible();
	await expect(title).toHaveCount(1);
	await page.waitForTimeout(400);
	const box = (await title.boundingBox())!;
	await page.mouse.move(box.x + 20, box.y + box.height / 2);
	await page.mouse.down();
	await page.waitForTimeout(3300);
	await page.mouse.up();
	await page.getByRole("button", { name: "Turn on" }).click();
	await page.getByRole("button", { name: "I saved it" }).click();
	await go(page, DEMO_CONVERSATION);
	await expect(card).toContainText("Mark as “He’s not interested”?");
	await banner.getByRole("button", { name: "Hide" }).click();
	await shot(page, "6-no");
	await card.getByRole("button", { name: "Mark" }).click();
	await expect(card).toHaveCount(0);
	await expect(
		main(page).locator('[data-slot="private-status-banner"]'),
	).toBeVisible();
});
