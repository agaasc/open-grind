import { expect, type Page, test } from "@playwright/test";

import { installTauriShim } from "../e2e/support/app";
import { seedPreferences } from "../e2e/support/app-data";
import { seedJournal } from "../e2e/support/meets";
import { installPhotoVaultShim } from "../e2e/support/photo-vault";
import { installPrivateHistoryShim } from "../e2e/support/private-history";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/my-${name}.png` });
}

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const NOW = new Date(2026, 11, 20, 18, 0).getTime();
const MARCO = 200_001;
const NICO = 200_002;

const media = (id: string, type = "photo") => ({
	...{ id, type, width: 96, height: 96, addedAt: NOW - DAY },
});
const meeting = (id: string, daysAgo: number, people: string[], stars = 4) => ({
	...{ id, at: NOW - daysAgo * DAY, people, stars, what: ["sex"] },
	...{ unknownPeople: 0, protection: null, did: [], place: "Home" },
	...{ address: "", note: "" },
});
const saved = (id: number, name: string, more = {}) => ({
	...{ kind: "profile", id, name, age: 29, photos: [], seenAt: NOW - DAY },
	info: { profileId: id, displayName: name, sexualPosition: 1 },
	...more,
});
const inVault = (id: string, group: object) => ({
	...{ kind: "photo", id, updatedAt: 1, savedAt: NOW - 2 * DAY },
	...{ media: [{ id }], type: "photo", width: 96, height: 96, size: 9 },
	...{ origin: id, order: 0 },
	group: { id: "a", source: "mine", title: "Album", ...group },
});

async function start(page: Page, plans: Record<string, unknown>[] = []) {
	await page.clock.install({ time: NOW });
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, {
		preferences: {
			health: {
				prep: {
					at: 1,
					item: {
						...{ kind: "medicine", use: "prepDaily", name: "PrEP" },
						...{ since: NOW - 9 * DAY, times: [22 * 60] },
						...{ left: 23, leftAt: NOW },
					},
				},
			},
		},
	});
	await seedJournal(page, {
		plans,
		people: [
			{
				...{ id: "marco", name: "Marco", profileId: MARCO },
				...{ verdict: "regular", phone: "+30 210 0000000" },
				media: [media("m1"), media("m2")],
			},
			{ id: "leo", name: "Leo", media: [] },
			{ id: "sam", name: "Sam", media: [media("s1")] },
		],
		meetings: [
			meeting("one", 1, ["marco"], 5),
			meeting("two", 13, ["leo", "sam"]),
		],
	});
	await installPhotoVaultShim(page);
	await page.addInitScript(
		([profiles, photos]) => {
			const internals = (
				window as unknown as {
					__TAURI_INTERNALS__: {
						invoke: (c: string, a?: unknown) => Promise<unknown>;
					};
				}
			).__TAURI_INTERNALS__;
			const others = internals.invoke;
			const asked: string[] = [];
			Object.assign(window, { __asked: asked });
			for (const photo of photos as { id: string }[])
				void others("photo_vault_write", {
					record: `photo:${photo.id}`,
					content: JSON.stringify(photo),
				});
			internals.invoke = (command, args) => {
				if (["request", "fetch_external"].includes(command))
					asked.push(command);
				if (command === "saved_profiles_load")
					return Promise.resolve(
						new TextEncoder().encode(JSON.stringify(profiles))
							.buffer,
					);
				return others(command, args);
			};
		},
		[
			[
				saved(MARCO, "Marco B", {
					contact: {
						...{ account: 100_001, wroteAt: NOW - 20 * HOUR },
						...{ talkedAt: NOW - 20 * HOUR, metres: 2000 },
						metresAt: NOW - DAY,
					},
				}),
				saved(NICO, "Nico", { favorite: true }),
				saved(200_003, "Theo"),
			],
			[
				inVault("v1", {}),
				inVault("v2", {
					...{ id: "b", source: "received", person: "Marco B" },
					profileId: MARCO,
				}),
			],
		] as const,
	);
	await page.route(/ogmedia/, (route) =>
		route.fulfill({
			contentType: "image/svg+xml",
			body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><rect width="9" height="9" fill="${/m1|m2/.test(route.request().url()) ? "#6d7f4a" : "#574a78"}"/></svg>`,
		}),
	);
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await page.goto("/");
	const parts = page.getByRole("group", { name: "Parts of Meets" });
	await expect(parts).toBeVisible();
	return {
		parts,
		tab: (name: string) =>
			page
				.locator('[data-slot="navbar"]')
				.getByRole("link", { name, exact: true })
				.click(),
		done: async () => {
			expect(uncaught).toEqual([]);
			const asked = await page.evaluate(
				() => (window as unknown as { __asked: string[] }).__asked,
			);
			expect(asked, "nothing is asked of any server").toEqual([]);
		},
	};
}
const opened = (page: Page) =>
	page.evaluate(() => sessionStorage.getItem("opened"));

test("opens with one Face ID and has all five tabs", async ({ page }) => {
	const { parts, tab, done } = await start(page);
	await parts.getByRole("button", { name: "Met", exact: true }).click();
	await expect(page.getByText("Marco", { exact: true })).toBeVisible();
	await shot(page, "1-meets");
	await page.getByRole("button", { name: "Search" }).click();
	await page.getByRole("searchbox").fill("le");
	await expect(page.getByText("Leo", { exact: true })).toBeVisible();
	await expect(page.getByText("Marco", { exact: true })).toHaveCount(0);

	await tab("Calendar");
	await expect(page).toHaveURL(/calendar/);
	await shot(page, "2-calendar");
	await tab("Health");
	await expect(page.getByText("PrEP").first()).toBeVisible();
	await shot(page, "3-health");
	await tab("Vault");
	const marco = page
		.locator('[data-slot="vault-group"]')
		.filter({ hasText: "Marco" });
	await expect(marco.getByRole("button")).toHaveCount(3);
	await shot(page, "4-vault");
	await tab("Settings");
	await expect(page.locator('[data-slot="folder-state"]')).toBeVisible();
	await shot(page, "5-settings");
	await done();
});

test("shows someone with all that is known, and asks where to open him", async ({
	page,
}) => {
	const { parts, done } = await start(page);
	await parts.getByRole("button", { name: "Met", exact: true }).click();
	await page.getByText("Marco", { exact: true }).click();
	const facts = page.locator('[data-slot="facts"]');
	await expect(facts).toContainText("Last wrote");
	await expect(facts).toContainText("Top");
	await expect(facts).toContainText("+30 210 0000000");
	await shot(page, "6-person");
	await page.getByRole("button", { name: "Open", exact: true }).click();
	const sheet = page.getByRole("dialog", { name: "Open Marco in" });
	await expect(sheet.getByRole("button")).toHaveCount(3);
	await shot(page, "7-open");
	await sheet.getByRole("button", { name: "Grindr, chat" }).click();
	expect(await opened(page)).toBe(`grindr://conversation?id=100001:${MARCO}`);
	await done();
});

test("links a dating profile after a look at it", async ({ page }) => {
	const { parts, done } = await start(page);
	await parts.getByRole("button", { name: "Met", exact: true }).click();
	await page.getByText("Leo", { exact: true }).click();
	await page
		.locator('[data-slot="dating-profiles"]')
		.getByRole("link", { name: "Add" })
		.click();
	const list = page.locator('[data-slot="profiles-to-link"]');
	await expect(list).toContainText("Nico");
	await expect(list).not.toContainText("Theo");
	await shot(page, "8-link");
	const field = page.getByRole("searchbox");
	await field.fill("300001");
	await expect(page.getByText("Not saved yet")).toBeVisible();
	await shot(page, "9-unknown");
	await page.getByRole("button", { name: "Look him up" }).click();
	expect(await opened(page)).toBe("opengrind://link?id=300001&name=Leo");
	await field.fill(String(NICO));
	await list.getByRole("link", { name: "Preview" }).click();
	await expect(page.locator('[data-slot="facts"]')).toContainText("Top");
	await shot(page, "10-preview");
	await page.getByRole("button", { name: "Link to Leo" }).click();
	await expect(page.locator('[data-slot="dating-profiles"]')).toContainText(
		"Linked",
	);
	await done();
});

test("shows one photo with several people, and takes it away again", async ({
	page,
}) => {
	const { tab, done } = await start(page);
	await tab("Vault");
	const groupOf = (name: string) =>
		page
			.locator('[data-slot="vault-group"]')
			.filter({ has: page.getByRole("heading", { name, exact: true }) });
	await groupOf("Marco").getByRole("button").first().click();
	const shown = page.locator('[data-slot="shown-with"]');
	await expect(shown).toContainText("Marco");
	await shown.getByRole("button", { name: "Add" }).click();
	await page
		.getByRole("dialog", { name: "Show with" })
		.getByRole("button", { name: "Leo", exact: true })
		.click();
	await expect(shown).toContainText("Leo");
	await shot(page, "11-photo");
	await page.goBack();
	await expect(groupOf("Leo").getByRole("button")).toHaveCount(1);
	await expect(groupOf("Marco").getByRole("button")).toHaveCount(3);

	await groupOf("Leo").getByRole("button").first().click();
	await page.getByRole("button", { name: "Delete", exact: true }).click();
	const asked = page.getByRole("dialog", { name: "Delete photo?" });
	await shot(page, "12-delete");
	await asked.getByRole("button", { name: "Remove from Marco" }).click();
	await page.goBack();
	await expect(groupOf("Marco").getByRole("button")).toHaveCount(2);
	await expect(groupOf("Leo").getByRole("button")).toHaveCount(1);
	await done();
});

test("exports the meets or health alone", async ({ page }) => {
	const { tab, done } = await start(page);
	await tab("Settings");
	await page.getByRole("link", { name: "Export" }).click();
	const part = page.locator('[data-slot="export"]');
	await expect(part).toContainText("3 people");
	await shot(page, "13-export");
	await part.getByRole("button", { name: /^Health/ }).click();
	await part.getByRole("button", { name: /^Meets/ }).click();
	await part.getByRole("button", { name: "Export", exact: true }).click();
	const asked = () =>
		page.evaluate(
			() =>
				(
					window as unknown as {
						__backupAsked?: { settings: string; records: boolean };
					}
				).__backupAsked,
		);
	await expect.poll(asked).toBeTruthy();
	const { settings, records } = (await asked())!;
	expect(records).toBe(false);
	expect(Object.keys(JSON.parse(settings) as object)).toEqual(["health"]);
	await done();
});

test("starts with the folder and the code of Open Grind", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: {} });
	await installPrivateHistoryShim(page);
	await installPhotoVaultShim(page);
	await page.goto("/");
	const first = page.locator('[data-slot="mymeets-start"]');
	await first.getByRole("button", { name: "Choose the iCloud" }).click();
	await expect(first).toContainText("iCloud folder chosen");
	await expect(
		first.getByRole("button", { name: "Get the code from Open Grind" }),
	).toBeVisible();
	await shot(page, "14-start");
	await first.getByRole("button", { name: "Scan or type" }).click();
	await page.getByRole("textbox").fill("0110-ABCD-EFGH-JKMN-PQRS-TVWX");
	await first.getByRole("button", { name: "Open", exact: true }).click();
	await expect(
		page.getByRole("group", { name: "Parts of Meets" }),
	).toBeVisible();
});

test.describe("on an iPad on its side", () => {
	test.use({ viewport: { width: 1194, height: 834 } });

	test("fills the screen, with one thing beside the other", async ({
		page,
	}) => {
		const { parts, tab, done } = await start(page);
		const nav = page.locator('[data-slot="navbar"]');
		const { width, height } = (await nav.boundingBox())!;
		expect(height).toBeGreaterThan(width);
		await parts.getByRole("button", { name: "Met", exact: true }).click();
		const side = page.locator('[data-slot="person-beside"]');
		await expect(
			side.getByRole("heading", { name: "Marco" }),
		).toBeVisible();
		await shot(page, "wide-1-meets");
		await page.getByRole("link", { name: /Leo/ }).click();
		await expect(side.getByRole("heading", { name: "Leo" })).toBeVisible();
		await expect(page).toHaveURL(/chat$/);
		await tab("Calendar");
		await expect(page.locator('[data-slot="wide-calendar"]')).toBeVisible();
		await shot(page, "wide-2-calendar");
		await tab("Health");
		await expect(page.locator("[data-side]")).toHaveCount(2);
		await shot(page, "wide-3-health");
		await tab("Settings");
		const beside = page.locator('[data-slot="settings-beside"]');
		await page.getByRole("link", { name: "Meets" }).nth(1).click();
		await expect(
			beside.getByRole("heading", { name: "Reminders" }),
		).toBeVisible();
		await expect(page).toHaveURL(/settings$/);
		await shot(page, "wide-4-settings");
		await tab("Vault");
		const picture = page.locator('[data-slot="vault-group"] img').first();
		await expect(picture).toHaveClass(/blur/);
		await shot(page, "wide-5-vault");
		await page.getByRole("switch", { name: "Show photos" }).click();
		await expect(picture).not.toHaveClass(/blur/);
		await shot(page, "wide-6-vault-clear");
		await page
			.locator('[data-slot="vault-group"]')
			.first()
			.getByRole("button")
			.first()
			.click();
		await expect(page.locator('[data-slot="shown-with"]')).toBeVisible();
		await shot(page, "wide-7-photo");
		await done();
	});
});

test("fills an iPad upright, with the tabs at the bottom", async ({ page }) => {
	await page.setViewportSize({ width: 834, height: 1194 });
	const { parts, tab } = await start(page);
	await parts.getByRole("button", { name: "Met", exact: true }).click();
	await shot(page, "upright-1-meets");
	const list = (await page
		.locator('[data-slot="private-people"]')
		.boundingBox())!;
	expect(list.width).toBeGreaterThan(750);
	await tab("Vault");
	await shot(page, "upright-2-vault");
});

test("has all of several days with someone in one place", async ({ page }) => {
	const { parts, tab, done } = await start(page, [
		{
			...{ id: "stay", people: ["marco"], time: "time" },
			...{ at: NOW - 2 * DAY, until: NOW + DAY, place: "Home" },
		},
	]);
	const card = page.locator('[data-slot="stay-now"]');
	await expect(card).toContainText("1 time so far");
	await card.getByRole("button", { name: "Sex" }).click();
	await page
		.getByRole("dialog", { name: "Sex with Marco" })
		.getByRole("button", { name: "Save", exact: true })
		.click();
	await expect(card).toContainText("2 times so far");
	await shot(page, "15-stay-now");
	await parts.getByRole("button", { name: "Met", exact: true }).click();
	await page
		.locator('[data-slot="private-people"]')
		.getByRole("link", { name: /Marco/ })
		.click();
	await page.locator('[data-slot="stay"]').click();
	await expect(page.locator('[data-slot="stay-day"]')).toHaveCount(2);
	await shot(page, "16-stay");
	await page.goBack();
	await page.goBack();
	await tab("Calendar");
	await expect(page.locator('[data-slot="stay"]')).toBeVisible();
	await shot(page, "17-stay-calendar");
	await done();
});

test("gets him ready, and logs an anonymous one", async ({ page }) => {
	const { tab, done } = await start(page);
	const add = () =>
		page
			.locator("[data-fixed-header]:visible")
			.getByRole("button", { name: "Add", exact: true })
			.click();
	await tab("Health");
	await add();
	await page
		.getByRole("dialog", { name: "Add" })
		.getByRole("link", { name: "Settings" })
		.click();
	const settings = page.locator('[data-slot="assistant-settings"]');
	await settings
		.getByRole("switch", { name: "For plans in which you bottom" })
		.click();
	await shot(page, "18-assistant-settings");
	await page.goBack();
	await add();
	await page.getByRole("button", { name: /^Prepare now/ }).click();
	const sheet = page.getByRole("dialog").last();
	await expect(sheet).toContainText("First step at");
	await shot(page, "19-prepare");
	await sheet.getByRole("button", { name: "Save" }).click();
	const card = page.locator('[data-slot="assistant"]:visible');
	await expect(card).toContainText("for 8:00 PM");
	await shot(page, "20-assistant");
	await card.getByRole("link").first().click();
	const steps = page.locator('[data-slot="prep-page"]');
	await expect(steps).toContainText("Prep for 8:00 PM");
	await shot(page, "21-steps");
	await steps.getByRole("button", { name: "Stop for today" }).click();
	await expect(card).toHaveCount(0);
	await add();
	await page
		.locator('[data-slot="quick-log"]')
		.getByRole("button", { name: "Bareback" })
		.click();
	await expect(page.getByText("Logged")).toBeVisible();
	await done();
});
