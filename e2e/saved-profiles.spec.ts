import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";
import { AVATAR_HOST, serveImages } from "./support/media";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/saved-${name}.png` });
}

const DAY = 86_400_000;

/** Stands in for the encrypted files on the device. */
async function installStore(page: Page, records: unknown[]) {
	await page.addInitScript((first) => {
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		const next = internals.invoke;
		const stored = new Map<string, string>(
			(first as { kind: string; id?: number }[]).map((record) => [
				record.kind === "profile" ? `p${String(record.id)}` : "grid",
				JSON.stringify(record),
			]),
		);
		Object.assign(window, { __saved: stored });
		internals.invoke = (cmd, args) => {
			switch (cmd) {
				case "saved_profiles_load":
					return Promise.resolve(
						new TextEncoder().encode(
							`[${[...stored.values()].join(",")}]`,
						).buffer,
					);
				case "saved_profiles_write":
					for (const [id, text] of (
						args as { records: [string, string][] }
					).records)
						stored.set(id, text);
					return Promise.resolve(null);
				case "saved_profiles_remove":
					for (const id of (args as { records: string[] }).records)
						stored.delete(id);
					return Promise.resolve(null);
				case "saved_profiles_photo":
					// Without a copy the picture server is asked.
					return Promise.reject(new Error("no copy"));
				case "saved_profiles_size":
					return Promise.resolve(180_000_000);
				case "saved_profiles_clear":
					stored.clear();
					return Promise.resolve(null);
				default:
					return next(cmd, args);
			}
		};
	}, records);
}

function person(id: number, name: string, more: object = {}) {
	const at = Date.now() - 3 * DAY;
	return {
		...{ kind: "profile", id, name, age: 34, favorite: false },
		...{ photos: [], kept: [], profile: null, firstAt: at, seenAt: at },
		...{ changedAt: at, gone: null, blockedAt: null },
		...more,
	};
}

test("keeps the profiles from Browse and shows those who are gone", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: {} });
	const at = Date.now() - 2 * DAY;
	await installStore(page, [
		person(900_001, "Gone Example"),
		person(900_002, "Blocker Example", { gone: { at, blocked: true } }),
		person(900_003, "Blocked Example", { blockedAt: at }),
	]);
	await openGrid(page);
	const stored = () =>
		page.evaluate(
			() =>
				(window as unknown as { __saved: Map<string, string> }).__saved
					.size,
		);
	await expect.poll(stored, { timeout: 20_000 }).toBeGreaterThan(10);
	const kept = await page.evaluate(() =>
		[
			...(
				window as unknown as { __saved: Map<string, string> }
			).__saved.values(),
		].join("\n"),
	);
	for (const never of [
		"hivStatus",
		"lastTestedDate",
		"distance",
		"onlineUntil",
	])
		expect(kept).not.toMatch(new RegExp(`"${never}":(?!null)`));

	await page.goto("/settings/app/saved-profiles");
	const rows = page.locator('[data-slot="saved-profiles"] li');
	await expect(rows.first()).toBeVisible();
	await shot(page, "1-list");
	await page.getByRole("button", { name: "I blocked", exact: true }).click();
	await expect(rows).toHaveCount(1);
	await shot(page, "2-blocked");
	await page.getByRole("searchbox").fill("nobody");
	await expect(rows).toHaveCount(0);

	await page.goto("/settings/app/saved-profiles/settings");
	await expect(page.getByRole("switch").first()).toBeChecked();
	await shot(page, "3-settings");

	expect(uncaught).toEqual([]);
});

test("shows a blocked profile as it was last seen", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await serveImages(page, AVATAR_HOST);
	await seedPreferences(page, { preferences: {} });
	await installStore(page, [
		person(900_002, "Blocker Example"),
		person(100_801, "Blocked Example", { photos: ["aa", "bb"] }),
	]);
	await page.addInitScript(() => {
		Object.assign(window, {
			__openGrindScreenshotScene: { maskedProfiles: [900_002, 100_801] },
		});
	});
	await openGrid(page);
	const hooks = await page.evaluate(() => "__openGrindScreenshots" in window);
	test.skip(!hooks, "needs a build with OPEN_GRIND_SCREENSHOTS=1");
	const main = page.locator("main:not([inert])");
	await page.goto("/profile/900002");
	await expect(main.getByText("Blocker Example").first()).toBeVisible();
	await expect(main.getByText(/^He blocked you, saved on/)).toBeVisible();
	await shot(page, "4-blocked-you");
	await page.goto("/profile/100801");
	await expect(main.getByText("Blocked Example").first()).toBeVisible();
	await expect(main.getByText(/^You blocked him, saved on/)).toBeVisible();
	await expect(main.locator('[data-slot="image-carousel-item"]')).toHaveCount(
		2,
	);
	await expect(page.getByText("Read your chat").first()).toBeVisible();
	await shot(page, "5-you-blocked");
	await main.getByRole("button", { name: "Profile menu" }).click();
	await expect(page.getByRole("menuitem", { name: "Unblock" })).toBeVisible();
	await shot(page, "6-unblock");
	await page.keyboard.press("Escape");
	await page.getByText("Read your chat").first().click();
	await expect(page).toHaveURL(/\/chat\/100801:/);
});
