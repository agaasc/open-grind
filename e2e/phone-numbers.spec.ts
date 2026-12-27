import { expect, type Page, test } from "@playwright/test";

import { DEMO_CONVERSATION, installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/phone-${name}.png` });
}

/** Chats of another account, all with invented numbers. */
async function installChats(page: Page) {
	await page.addInitScript(() => {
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
					at: now - index * 86_400_000,
					mine: Array.isArray(text),
					text: Array.isArray(text) ? text[0] : text,
				})),
			},
		});
		const chats = [
			chat(100001, "Sam", [
				"ok see you",
				"call me 070 174 06 05",
				["mine is +44 7700 900999"],
			]),
			chat(7, "Max", ["whatsapp me +44 7700 900123"]),
			chat(8, "Nikos", ["6900000001 my number"]),
			chat(9, "Leo", ["order 4839201745 is on the way"]),
			chat(10, "Tom", ["new phone +44 7700 900456"]),
		];
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		const next = internals.invoke;
		const opened: string[] = [];
		Object.assign(window, {
			__opened: opened,
			__TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener() {} },
		});
		internals.invoke = (cmd, args) => {
			if (cmd === "old_chats_load")
				return Promise.resolve(
					new TextEncoder().encode(JSON.stringify(chats)).buffer,
				);
			if (cmd === "contact_number_pick")
				return Promise.resolve("(070) 174 06-33");
			if (cmd === "plugin:opener|open_url") {
				opened.push((args as { url: string }).url);
				return Promise.resolve(null);
			}
			return next(cmd, args);
		};
	});
}

async function start(page: Page) {
	await installTauriShim(page, { platform: "ios" });
	await installChats(page);
	await seedPreferences(page, {
		preferences: {
			phones: {
				"10": {
					number: "+447700900400",
					at: 1,
					name: "Tom",
					photo: null,
				},
			},
		},
	});
	await openGrid(page);
}

test("takes a number from the chat or the contacts, and asks for its country code", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await start(page);
	await page.goto("/profile/100001");
	const chip = page.locator('main:not([inert]) [data-slot="profile-phone"]');
	await chip.scrollIntoViewIfNeeded();
	await expect(chip).toContainText("Add phone number");
	await shot(page, "1-profile");
	await chip.click();
	const sheet = page.getByRole("dialog");
	const field = sheet.getByLabel("Number, only you see it");
	await expect(field).toHaveValue("070 174 0605");
	await expect(sheet).toContainText("call me 070 174 06 05");
	await expect(sheet).not.toContainText("900 999");
	await shot(page, "2-sheet");
	await sheet.getByRole("button", { name: "Choose from Contacts" }).click();
	await expect(field).toHaveValue("070 174 0633");
	await sheet.getByRole("button", { name: "Save", exact: true }).click();
	await expect(sheet).toContainText("Which country code?");
	await expect(
		sheet.getByRole("button", { name: "Save", exact: true }),
	).toBeDisabled();
	await sheet.getByRole("textbox", { name: "Country code" }).fill("+46");
	await expect(sheet).toContainText("+46 701 740 633");
	await shot(page, "3-code");
	await sheet.getByRole("button", { name: "Save", exact: true }).click();
	await expect(chip).toContainText("+46 701 740 633");
	await shot(page, "4-saved");
	await chip.click();
	const uses = page.getByRole("dialog");
	await shot(page, "5-uses");
	for (const name of ["Call", "Message", "WhatsApp"])
		await uses.getByRole("button", { name, exact: true }).click();
	await expect
		.poll(() =>
			page.evaluate(
				() => (window as unknown as { __opened: string[] }).__opened,
			),
		)
		.toEqual([
			"tel:+46701740633",
			"sms:+46701740633",
			"https://wa.me/46701740633",
		]);
	await uses.getByRole("button", { name: "Remove number" }).click();
	await expect(chip).toContainText("Add phone number");
	// He said no to a number here, so what is in the chat is not offered.
	await expect(page.locator('[data-slot="phone-found"]')).toHaveCount(0);
	expect(uncaught).toEqual([]);
});

test("finds the numbers in all chats, and then offers one on the profile", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await start(page);
	await page.goto("/settings/app");
	await page.locator('a[href="/settings/app/phone-numbers"]').click();
	const main = page.locator("main:not([inert])");
	const rows = main.getByRole("checkbox");
	await expect(rows).toHaveCount(5);
	const row = (name: string) => rows.filter({ hasText: name });
	for (const [name, on] of [
		["Sam", "true"],
		["Max", "true"],
		["Nikos", "true"],
		["Leo", "false"],
		["Tom", "false"],
	] as const)
		await expect(row(name)).toHaveAttribute("aria-checked", on);
	await expect(row("Leo")).toContainText("Not sure");
	await expect(row("Tom")).toContainText("Replaces +44 770 090 0400");
	await shot(page, "6-all");
	await row("Sam").click();
	await main.getByRole("button", { name: "Save 2 numbers" }).click();
	await expect(main).toContainText("1 number has no international code");
	await main.getByRole("textbox", { name: "for Nikos" }).fill("30");
	await expect(main).toContainText("+30 690 000 0001");
	await shot(page, "7-codes");
	await main.getByRole("button", { name: "Save 2 numbers" }).click();
	await expect(rows).toHaveCount(3);
	await shot(page, "8-left");

	await page
		.getByRole("link", { name: /^Inbox/ })
		.first()
		.click();
	await page.locator(`a[href^="${DEMO_CONVERSATION}"]`).first().click();
	await page
		.locator('nav a[href="/profile/100001"]:not([tabindex="-1"])')
		.last()
		.click();
	const offer = page.locator('[data-slot="phone-found"]');
	await offer.scrollIntoViewIfNeeded();
	await shot(page, "9-offer");
	await offer.getByRole("button", { name: "Save", exact: true }).click();
	const sheet = page.getByRole("dialog");
	await expect(sheet.getByRole("textbox")).toHaveValue("070 174 0605");
	expect(uncaught).toEqual([]);
});
