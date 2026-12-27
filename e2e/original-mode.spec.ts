import { writeFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";

declare const process: { env: Record<string, string | undefined> };

/**
 * Walks the app and notes every screen as words. Run on the base version and
 * here, both have to say the same: OUT_DIR names where to put it.
 */
const lines: string[] = [];
let number = 0;

async function note(page: Page, name: string) {
	await page.waitForTimeout(700);
	const said = await page.locator("body").ariaSnapshot();
	lines.push(`## ${name}`, said);
	const dir = process.env.OUT_DIR;
	if (!dir) return;
	number += 1;
	await page.screenshot({
		path: `${dir}/${String(number).padStart(2, "0")}-${name}.png`,
		animations: "disabled",
	});
	writeFileSync(`${dir}/said.txt`, lines.join("\n"));
}

const main = (page: Page) => page.locator("main:not([inert])").last();

test("in the original mode the app is the base version", async ({ page }) => {
	test.setTimeout(240_000);
	page.setDefaultTimeout(10_000);
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await page.addInitScript(() =>
		localStorage.setItem(
			"extra-features",
			JSON.stringify({ original: true, off: [] }),
		),
	);
	await installTauriShim(page, { platform: "ios" });
	await openGrid(page);
	await note(page, "browse");
	await page.getByRole("button", { name: "All filters" }).click();
	await note(page, "filters");
	await page.keyboard.press("Escape");
	await page
		.getByRole("button", { name: /location/i })
		.first()
		.click();
	await note(page, "location");
	await page.goto("/profile/100001");
	await note(page, "profile");
	await main(page)
		.locator('[data-slot="profile-scroller"]')
		.evaluate((one) => one.scrollTo(0, one.scrollHeight))
		.catch(() => undefined);
	await note(page, "profile-end");
	await page.goto("/right-now");
	await note(page, "right-now");
	await page.goto("/interest");
	await note(page, "interest");
	await page.goto("/chat");
	await expect(page.locator("[data-conversation-id]").first()).toBeVisible();
	await note(page, "inbox");
	await page.goto("/chat/100002:123456000");
	await expect(
		main(page).locator('[data-slot="message"]').first(),
	).toBeVisible();
	await note(page, "chat");
	for (const which of ["first", "last"] as const) {
		const message = main(page).locator('[data-slot="message"]')[which]();
		await message.scrollIntoViewIfNeeded();
		await message
			.locator('[data-slot="message-bubble"], a')
			.first()
			.click({ button: "right" });
		await note(page, `message-menu-${which}`);
		await page.keyboard.press("Escape");
	}
	await page
		.getByRole("button", { name: /attach|add/i })
		.first()
		.click();
	await note(page, "attachments");
	const albums = page.getByRole("tab", { name: "Albums" });
	if (await albums.isVisible()) {
		await albums.click();
		await page
			.getByRole("dialog")
			.getByRole("gridcell")
			.first()
			.click()
			.catch(() => undefined);
		await note(page, "attachments-albums");
	}
	for (const path of [
		"/settings",
		"/settings/app",
		"/settings/app/display",
		"/settings/profile",
		"/settings/albums",
	]) {
		await page.goto(path);
		await note(page, path.slice(1).replaceAll("/", "-"));
	}
	expect(uncaught).toEqual([]);
	expect(lines.join("\n")).not.toMatch(/vault|journal|added\./i);
});
