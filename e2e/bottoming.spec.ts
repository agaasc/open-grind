import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";
import { openMeets, seedJournal } from "./support/meets";

declare const process: { env: Record<string, string | undefined> };

const at = (hour: number, minute = 0) =>
	new Date(2027, 0, 2, hour, minute).getTime();

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.clock.runFor(1500);
	await page.screenshot({ path: `${dir}/prep-${name}.png` });
}
const here = (page: Page) =>
	page.locator('main:not([inert]) [data-slot="health"]');

async function start(
	page: Page,
	{
		now,
		health = {},
		journal = {},
	}: { now: number } & Record<string, object | number>,
) {
	await page.clock.install({ time: now as number });
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: { health } });
	await seedJournal(page, {
		people: [{ id: "leo", name: "Leo" }],
		...(journal as object),
	});
	await openGrid(page);
}
async function openHealth(page: Page) {
	await openMeets(page, "Next");
	await page
		.locator('main:not([inert]) [data-slot="inbox-tabs"]')
		.getByRole("button", { name: "Health" })
		.click();
}
const item = (one: object) => ({ at: 1, item: one });
const ON = item({ kind: "assistant", on: true });

test("asks in a plan in which he bottoms, and then gets him ready", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await start(page, {
		now: at(12),
		journal: {
			plans: [
				{
					...{ id: "plan", people: ["leo"], at: at(21) },
					...{ time: "time", agreed: ["Bareback"] },
				},
			],
		},
	});
	await openMeets(page, "Next");
	await page.getByRole("button", { name: /Leo/ }).first().click();
	await page.getByRole("button", { name: "Change" }).first().click();
	const plan = page.locator('[data-slot="plan-assistant"]');
	await plan.getByRole("button", { name: "Top" }).click();
	await expect(plan.getByText("Use the bottoming assistant?")).toHaveCount(0);
	await plan.getByRole("button", { name: "Bottom", exact: true }).click();
	await expect(plan).toContainText("First step at 6:00 PM");
	await plan.scrollIntoViewIfNeeded();
	await shot(page, "1-ask");
	await plan.getByRole("button", { name: "Yes" }).click();
	await expect(
		plan.getByRole("switch", { name: "Bottoming assistant" }),
	).toBeChecked();
	await plan.getByRole("button", { name: /Steps for this one/ }).click();
	await plan.getByRole("switch", { name: "Toilet" }).click();
	await shot(page, "2-plan");
	await page
		.getByRole("dialog")
		.getByRole("button", { name: "Save", exact: true })
		.last()
		.click();
	await expect(plan).toHaveCount(0);
	await page.keyboard.press("Escape");
	await openHealth(page);
	const card = here(page).locator('[data-slot="assistant"]');
	await expect(card).toContainText("First step at 6:00 PM, Leo");
	await page.clock.setSystemTime(at(18, 5));
	await page.clock.runFor(61_000);
	await expect(card).toContainText("Last proper meal");
	await card.getByRole("button", { name: "What to eat" }).click();
	await expect(page.getByRole("dialog")).toContainText("Mashed potato");
	await shot(page, "3-food");
	await page.keyboard.press("Escape");
	await card.getByRole("button", { name: "I have eaten" }).click();
	await expect(card).toContainText("Rinse");
	await expect(card).not.toContainText("Toilet");
	expect(uncaught).toEqual([]);
});

test("counts the rinses, waits, and says when it is enough", async ({
	page,
}) => {
	await start(page, {
		now: at(19, 35),
		health: {
			assistant: ON,
			"prep-of:x": item({ kind: "prep", at: at(21) }),
		},
	});
	await openHealth(page);
	const card = here(page).locator('[data-slot="assistant"]');
	await expect(card).toContainText("Rinse");
	await expect(card).toContainText("7:30 PM to 8:15 PM, for 9:00 PM");
	await shot(page, "4-card");
	await card.getByRole("button", { name: "Start" }).click();
	const sheet = page.getByRole("dialog");
	await expect(sheet).toContainText("Rinse 1 of 2");
	await sheet.getByRole("button", { name: "It’s out again" }).click();
	await shot(page, "5-look");
	await sheet.getByRole("button", { name: "Particles" }).click();
	await expect(sheet.getByRole("timer")).toHaveText(/7:[23]\d/);
	await shot(page, "6-wait");
	await page.clock.runFor(8 * 60_000);
	await expect(sheet).toContainText("Rinse 2 of 2");
	await sheet.getByRole("button", { name: "It’s out again" }).click();
	await sheet.getByRole("button", { name: "Particles" }).click();
	await expect(sheet).toContainText("That’s enough");
	await shot(page, "7-enough");
	await sheet.getByRole("button", { name: "One more, only today" }).click();
	await expect(sheet).toContainText("Rinse 3 of 3");
	await page.clock.runFor(8 * 60_000);
	await sheet.getByRole("button", { name: "It’s out again" }).click();
	await sheet.getByRole("button", { name: "Particles" }).click();
	await expect(
		sheet.getByRole("button", { name: "One more, only today" }),
	).toHaveCount(0);
	await sheet.getByRole("button", { name: "Done" }).click();
	await expect(sheet).toHaveCount(0);
	await expect(card).not.toContainText("Toilet");
	await card.getByRole("link").first().click();
	const steps = page.locator('[data-slot="prep-page"]');
	await expect(steps).toContainText("Prep for 9:00 PM");
	await shot(page, "8-steps");
	await steps.getByRole("button", { name: "+15 min" }).click();
	await expect(steps).toContainText("Prep for 9:15 PM");
});

test("has the medicines only when they are his, and warns of poppers", async ({
	page,
}) => {
	const medicine = (use: string, name: string) =>
		item({ kind: "medicine", use, name, since: at(0), times: [] });
	await start(page, {
		now: at(18, 40),
		health: {
			assistant: item({ kind: "assistant", on: true, useHelper: true }),
			cialis: medicine("erection", "Tadalafil"),
			plan: item({
				...{ kind: "planned", at: at(21), bareback: true },
				...{ prep: null, helper: "cialis" },
			}),
			"prep-of:plan": item({ kind: "prep", at: at(21), plan: "plan" }),
		},
		journal: {
			plans: [
				{
					...{
						id: "plan",
						people: ["leo"],
						at: at(21),
						time: "time",
					},
					...{ agreed: ["Bareback", "Poppers"], assist: true },
				},
			],
		},
	});
	await openHealth(page);
	await here(page)
		.locator('[data-slot="assistant"]')
		.getByRole("link")
		.first()
		.click();
	const steps = page.locator('[data-slot="prep-page"]');
	await expect(steps).toContainText("Not together with Tadalafil");
	await shot(page, "9-poppers");
	await steps.getByRole("button", { name: "Without Tadalafil" }).click();
	await expect(steps).not.toContainText("Tadalafil");
});

test("has everything in its settings", async ({ page }) => {
	await start(page, { now: at(12), health: {} });
	await openHealth(page);
	await here(page)
		.page()
		.getByRole("button", { name: "Add", exact: true })
		.click();
	const add = page.getByRole("dialog", { name: "Add" });
	await shot(page, "10-add");
	await add.getByRole("switch", { name: "Use it" }).click();
	await add.getByRole("link", { name: "Settings" }).click();
	const settings = page.locator('[data-slot="assistant-settings"]');
	await expect(
		settings.getByRole("switch", { name: "For plans in which you bottom" }),
	).toBeChecked();
	await shot(page, "11-settings");
	await settings.getByRole("button", { name: /^Rinse/ }).click();
	const step = page.getByRole("dialog", { name: "Rinse" });
	await shot(page, "12-step");
	await step.getByRole("button", { name: "More, Starts before" }).click();
	await step.getByRole("button", { name: "Save" }).click();
	await expect(settings).toContainText("1 h 35 min before");
	await settings.getByRole("button", { name: /From your own/ }).click();
	await expect(page.getByRole("dialog")).toContainText(
		"None of yours fit here",
	);
	await shot(page, "13-medicines");
	await page.keyboard.press("Escape");
	await settings
		.getByRole("button", { name: "Everything as it was" })
		.click();
	await page.getByRole("alertdialog").getByRole("button").last().click();
	await expect(settings).toContainText("1 h 30 min before");
});

test("logs an anonymous one with two taps", async ({ page }) => {
	await start(page, {
		now: at(12),
		health: {
			doxy: item({
				...{ kind: "medicine", use: "doxy", name: "Doxy", pills: 2 },
				...{ since: at(0), times: [] },
			}),
		},
	});
	await openHealth(page);
	const quick = page.locator('[data-slot="quick-log"]');
	const add = () =>
		page.getByRole("button", { name: "Add", exact: true }).click();
	await add();
	await quick.getByRole("button", { name: "Condom" }).click();
	await expect(quick).toHaveCount(0);
	await expect(here(page).getByRole("article", { name: "Doxy" })).toHaveCount(
		0,
	);
	await add();
	await quick.getByRole("button", { name: "1 hour ago" }).click();
	await quick.getByRole("button", { name: "Bareback" }).click();
	await expect(
		here(page).getByRole("article", { name: "Doxy" }),
	).toBeVisible();
	await openMeets(page, "Met");
	await page.getByRole("button", { name: "Calendar" }).click();
	await expect(page.locator("main:not([inert])")).toContainText(
		"2 meets this month",
	);
	await shot(page, "14-quick");
});
