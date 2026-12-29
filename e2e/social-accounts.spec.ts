import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { leaveDetails, openDetails, saveDetails } from "./support/details";
import { seedPreferences } from "./support/app-data";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/social-${name}.png` });
}

test("keeps the accounts someone gives, from the chat or by hand", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, {
		preferences: {
			phones: {
				"100001": {
					...{ number: "0701740605", at: 1 },
					...{ name: "James", photo: null },
				},
			},
			socials: {
				"100001": {
					accounts: [
						{ network: "instagram", handle: "james.example" },
					],
					...{ declined: [], at: 1, name: "James", photo: null },
				},
			},
		},
	});
	await page.addInitScript(() => {
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		const next = internals.invoke;
		const opened: string[] = [];
		Object.assign(window, { __opened: opened });
		internals.invoke = (cmd, args) => {
			if (cmd !== "plugin:opener|open_url") return next(cmd, args);
			opened.push((args as { url: string }).url);
			return Promise.resolve(null);
		};
	});
	await openGrid(page);
	await page.goto("/profile/100001");
	const main = page.locator("main:not([inert])");
	const accounts = main.locator('[data-slot="profile-account"]');
	await expect(accounts).toHaveCount(1);
	await accounts.first().scrollIntoViewIfNeeded();
	await expect(main.locator('[data-slot="add-account"]')).toHaveCount(0);
	const form = await openDetails(page);
	const telegram = form.getByRole("textbox", { name: "Telegram" });
	await telegram.fill("two words");
	const bar = main.locator('[data-slot="save-changes-bar"]');
	await bar.getByRole("button").click();
	await expect(form).toContainText("This can’t be an account there");
	await shot(page, "1-wrong");
	await telegram.fill("https://t.me/james_example");
	await form.getByRole("textbox", { name: "Viber" }).fill("+46701740605");
	await saveDetails(page);
	await expect(telegram).toHaveValue("james_example");
	await shot(page, "2-saved");
	await leaveDetails(page);
	await expect(accounts).toHaveCount(3);
	await shot(page, "3-profile");
	const sheet = page.getByRole("dialog");
	// The mouse still rests on it, which keeps it there.
	const told = page.locator("[data-sonner-toast]");
	await told.locator("[data-close-button]").click();
	await expect(told).toHaveCount(0);
	await accounts.last().click();
	await shot(page, "4-use");
	await sheet.getByRole("button", { name: "Open Viber" }).click();
	await expect
		.poll(() =>
			page.evaluate(
				() => (window as unknown as { __opened: string[] }).__opened,
			),
		)
		.toEqual(["viber://chat?number=%2B46701740605"]);
	await sheet.getByRole("button", { name: "Remove account" }).click();
	await expect(accounts).toHaveCount(2);
	expect(uncaught).toEqual([]);
});

test("keeps the account someone shows on his profile", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	const patras = {
		name: "\u03a0\u03ac\u03c4\u03c1\u03b1",
		region: "\u0394\u03b7\u03bc\u03bf\u03c4\u03b9\u03ba\u03ae \u0395\u03bd\u03cc\u03c4\u03b7\u03c4\u03b1 \u03a0\u03b1\u03c4\u03c1\u03ad\u03c9\u03bd, Greece",
		...{ lat: 38.25, lon: 21.73 },
	};
	const ids = Array.from({ length: 12 }, (_, at) => 100_002 + at);
	await seedPreferences(page, {
		preferences: {
			cities: Object.fromEntries(
				ids.map((id) => [
					id,
					{ city: patras, at: 1, name: null, photo: null },
				]),
			),
		},
	});
	await openGrid(page);
	const main = page.locator("main:not([inert])");
	const accounts = main.locator('[data-slot="profile-account"]');
	let kept = false;
	for (const id of ids) {
		await page.goto(`/profile/${id}`);
		await expect(
			main.locator('[data-slot="profile-status-row"]').first(),
		).toBeVisible();
		await page.waitForTimeout(400);
		kept = (await accounts.count()) > 0;
		if (kept) break;
	}
	expect(kept).toBe(true);
	await expect(main.locator('[data-slot="profile-city"]')).toContainText(
		`${patras.name} Greece`,
	);
	await shot(page, "7-official");
});
