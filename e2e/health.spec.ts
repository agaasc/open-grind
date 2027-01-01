import { expect, type Page, test } from "@playwright/test";

import {
	DEMO_CONVERSATION,
	DEMO_CONVERSATION_ID,
	installTauriShim,
	openGrid,
} from "./support/app";
import { seedPreferences } from "./support/app-data";
import { seedJournal } from "./support/meets";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/${name}.png` });
}
const here = (page: Page) =>
	page.locator('main:not([inert]) [data-slot="health"]');

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** A Tuesday, a while after ten. */
const NOW = new Date(2026, 11, 29, 22, 10).getTime();
const OWN_PROFILE = 123_456_000;
const HIM = DEMO_CONVERSATION_ID.split(":")
	.map(Number)
	.find((id) => id !== OWN_PROFILE)!;

type Item = Record<string, unknown>;
const kept = (items: Record<string, Item>) =>
	Object.fromEntries(
		Object.entries(items).map(([id, item]) => [id, { item, at: 1 }]),
	);
const medicine = (use: string, name: string, more: Item = {}) => ({
	...{ kind: "medicine", use, name, since: NOW - 28 * DAY, times: [] },
	...more,
});
const PREP = medicine("prepDaily", "PrEP", {
	...{ times: [22 * 60], left: 30, leftAt: NOW - 8 * DAY },
});
const tenAt = (daysAgo: number) => {
	const day = new Date(NOW);
	day.setDate(day.getDate() - daysAgo);
	return day.setHours(22, 0, 0, 0);
};
const taken = Object.fromEntries(
	Array.from({ length: 28 }, (_, index) => index + 1)
		.filter((daysAgo) => ![8, 26].includes(daysAgo))
		.map((daysAgo) => [
			`prep@${tenAt(daysAgo)}`,
			{
				...{ kind: "dose", medicine: "prep", due: tenAt(daysAgo) },
				state: "taken",
				at:
					tenAt(daysAgo) +
					([13, 20].includes(daysAgo) ? 3 * HOUR : 0),
			},
		]),
);

async function start(page: Page, items: Record<string, Item>) {
	await page.clock.install({ time: NOW });
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, {
		preferences: {
			health: kept({
				settings: {
					kind: "settings",
					zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
				},
				...items,
			}),
		},
	});
}
async function openHealth(page: Page, part: "Today" | "Tests" | "History") {
	await openGrid(page);
	await page.locator('nav a[href="/chat"]').click();
	await page
		.locator('main:not([inert]) [data-slot="inbox-tabs"]')
		.getByRole("button", { name: "Health" })
		.click();
	const parts = page.getByRole("group", { name: "Parts of Health" });
	await expect(parts).toBeVisible();
	await parts.getByRole("button", { name: part, exact: true }).click();
}

test("says what to take, moves it, and counts the pills", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await start(page, {
		...{ prep: PREP, ...taken },
		doxy: medicine("doxy", "Doxy", { pills: 2, left: 2 }),
		blue: medicine("erection", "Cialis", { left: 6 }),
		night: { kind: "sex", at: NOW - 22.5 * HOUR, meet: null },
	});
	await openHealth(page, "Today");
	const prep = here(page).getByRole("article", { name: "PrEP" });
	await expect(prep).toContainText("23 left");
	const doxy = here(page).getByRole("article", { name: "Doxy" });
	await expect(doxy).toContainText("49 h");
	await expect(here(page)).toContainText(
		"Cialis and poppers: dangerous together",
	);
	await shot(page, "health-1-today");

	await prep.getByRole("button", { name: "Later today" }).click();
	const window = page.getByRole("dialog", { name: "New time today" });
	await window.getByLabel("PrEP").fill("23:30");
	await shot(page, "health-2-later");
	await window.getByRole("button", { name: "Save" }).click();
	await expect(prep).toContainText("11:30");

	await prep.getByRole("button", { name: "Taken" }).click();
	await expect(prep).toHaveCount(0);
	const left = here(page).getByRole("group", { name: "Pills left" });
	await expect(left.getByRole("button", { name: /PrEP/ })).toContainText(
		"22",
	);

	await doxy.getByRole("button", { name: "Taken" }).click();
	await expect(doxy).toHaveCount(0);
	await expect(left.getByRole("button", { name: /Doxy/ })).toContainText(
		"0 doses",
	);
	await expect(here(page)).toContainText("All taken");
	await here(page).getByRole("button", { name: "Bareback" }).click();
	// The dose of a minute ago covers what was before it, not this.
	await expect(doxy).toContainText("Not before");
	await expect(doxy.getByRole("button", { name: "Taken" })).toBeDisabled();
	await shot(page, "health-3-again");
	expect(uncaught).toEqual([]);
});

test("adds a medicine, and warns of what does not go together", async ({
	page,
}) => {
	await start(page, {});
	await openHealth(page, "Today");
	await expect(here(page)).toContainText("No medicines yet");
	const add = async (
		use: string,
		change?: (box: ReturnType<Page["getByRole"]>) => Promise<void>,
	) => {
		await page
			.locator("[data-fixed-header]:visible")
			.getByRole("button", { name: "Add", exact: true })
			.click();
		await page
			.getByRole("dialog", { name: "Add" })
			.getByRole("button", { name: "Medicine" })
			.click();
		const box = page.getByRole("dialog", { name: "Medicine" });
		await box.getByRole("button", { name: use, exact: true }).click();
		await change?.(box);
		await shot(page, `health-4-${use.replace(/\W/g, "")}`);
		await box.getByRole("button", { name: "Save" }).click();
		await expect(box).toHaveCount(0);
	};
	await add("HIV treatment", async (box) => {
		await box.getByLabel("Time", { exact: true }).fill("08:00");
		await box.getByLabel("Contains ritonavir or cobicistat").click();
		await box.getByLabel("Count them").click();
		await box.getByRole("button", { name: "Add 30" }).click();
	});
	await expect(here(page)).not.toContainText("stronger");
	await add("Erection helper");
	await expect(here(page)).toContainText(
		"Your HIV pill makes Cialis much stronger. Ask your doctor first",
	);
	const left = here(page).getByRole("group", { name: "Pills left" });
	await expect(left).toContainText("60");
});

test("keeps test days with many results, and its own tests", async ({
	page,
}) => {
	await start(page, {
		autumn: {
			...{ kind: "testDay", day: NOW - 100 * DAY },
			results: [
				{ test: "hiv", result: "negative" },
				{ test: "hepatitisC", result: "negative" },
				{ test: "kidneys", result: "negative" },
			],
		},
	});
	await seedJournal(page, {
		people: [
			{ id: "marco", name: "Marco" },
			{ id: "theo", name: "Theo", profileId: HIM },
		],
		meetings: [
			{
				...{ id: "a", at: NOW - 10 * DAY, people: ["marco", "theo"] },
				protection: "none",
			},
			{ id: "b", at: NOW - 40 * DAY, people: [], unknownPeople: 1 },
			{ id: "c", at: NOW - 80 * DAY, people: ["marco"] },
		],
	});
	await openHealth(page, "Tests");
	await here(page).getByRole("button", { name: "Add, Test days" }).click();
	const box = page.getByRole("dialog", { name: "Test day" });
	const tested = box.getByRole("group", { name: "Tested" });
	for (const name of ["HIV", "Syphilis", "Gonorrhea"])
		await tested.getByRole("button", { name, exact: true }).click();
	await box
		.getByRole("group", { name: "Gonorrhea", exact: true })
		.getByRole("button", { name: "Pee" })
		.click();
	await tested.getByRole("button", { name: "+ Add" }).click();
	await box
		.getByRole("textbox", { name: "Name of the test" })
		.fill("Mycoplasma");
	await box.getByRole("button", { name: "Add", exact: true }).click();
	await expect(
		tested.getByRole("button", { name: "Mycoplasma" }),
	).toHaveAttribute("aria-pressed", "true");
	await box.getByRole("button", { name: "All negative" }).click();
	const result = (name: string, value: string) =>
		box
			.getByRole("group", { name, exact: true })
			.getByRole("button", { name: value });
	await result("Syphilis", "Waiting").click();
	await result("Gonorrhea, throat", "Pos").click();
	await shot(page, "health-5-test");
	await box.getByRole("button", { name: "Save" }).click();

	const last = here(page).getByRole("group", {
		name: "Last result of each",
	});
	await expect(last).toContainText(/Gonorrhea\s*Positive/);
	await expect(last).toContainText(/Syphilis\s*Waiting/);
	await expect(last).toContainText(/Mycoplasma\s*Negative/);
	await expect(last).toContainText(/Kidneys\s*Fine/);
	const inform = here(page).getByRole("button", { name: /3 to inform/ });
	await shot(page, "health-6-tests");
	await inform.click();
	const sheet = page.getByRole("dialog", { name: "To inform" });
	await expect(sheet.getByRole("listitem")).toHaveCount(3);
	await sheet
		.getByRole("listitem")
		.filter({ hasText: "Marco" })
		.getByRole("button", { name: "Mark informed" })
		.click();
	await expect(
		sheet.getByRole("button", { name: "Informed", exact: true }),
	).toHaveCount(1);
	await shot(page, "health-7-inform");
	await page.keyboard.press("Escape");
	await expect(
		here(page).getByRole("button", { name: /2 to inform/ }),
	).toContainText("1 informed");

	await here(page).getByRole("button", { name: "Add, Vaccines" }).click();
	const vaccine = page.getByRole("dialog", { name: "Vaccine" });
	await vaccine.getByRole("button", { name: "+ Add" }).click();
	await vaccine
		.getByRole("textbox", { name: "Name of the vaccine" })
		.fill("Typhoid");
	await vaccine.getByRole("button", { name: "Add", exact: true }).click();
	await vaccine.getByRole("button", { name: "Add a dose" }).click();
	await shot(page, "health-8-vaccine");
	await vaccine.getByRole("button", { name: "Save" }).click();
	await expect(here(page)).toContainText("Typhoid");

	// The mark in the list, in the chat and on his profile.
	await page
		.locator('main:not([inert]) [data-slot="inbox-tabs"]')
		.getByRole("button", { name: "Chats" })
		.click();
	const mark = page.locator('main:not([inert]) [data-slot="health-mark"]');
	await expect(mark).toHaveText("To inform");
	await shot(page, "health-9-list");
	await page.locator(`a[href="${DEMO_CONVERSATION}"]:visible`).click();
	await expect(
		page.locator('[data-slot="health-mark"]:visible').last(),
	).toHaveAttribute("aria-label", "To inform");
	await shot(page, "health-10-chat");
	await page.locator('[data-slot="health-mark"]:visible').last().click();
	const card = page.locator(
		'main:not([inert]) [data-slot="private-history"]',
	);
	await expect(card).toContainText("Gonorrhea, not informed");
	await card.scrollIntoViewIfNeeded();
	await shot(page, "health-11-profile");
	await card.getByRole("button", { name: "Mark informed" }).click();
	await expect(card).toContainText("Gonorrhea, informed");
});

test("shows how regular he is, and has its settings", async ({ page }) => {
	await start(page, {
		...{ prep: PREP, ...taken },
		doxy: medicine("doxy", "Doxy", { pills: 2 }),
		...Object.fromEntries(
			[3, 20, 35, 40, 70].map((daysAgo) => [
				`doxy:${daysAgo}`,
				{
					...{ kind: "dose", medicine: "doxy", due: null },
					...{ state: "taken", at: NOW - daysAgo * DAY, pills: 2 },
				},
			]),
		),
	});
	await openHealth(page, "History");
	await expect(here(page)).toContainText("93%");
	await expect(
		here(page).getByRole("listitem", { name: "Dec 21, missed" }),
	).toBeVisible();
	await shot(page, "health-12-history");
	await here(page).getByRole("button", { name: "Doxy" }).click();
	await expect(here(page)).toContainText("Doxy per month");
	await shot(page, "health-13-doxy");
	await page
		.locator("[data-fixed-header]:visible")
		.getByRole("link", { name: "Health settings" })
		.click();
	const main = page.locator("main:not([inert])");
	await expect(main.getByText("PEP after missed PrEP")).toBeVisible();
	await expect(
		main.getByRole("switch", { name: "PEP after missed PrEP" }),
	).not.toBeChecked();
	await main.getByRole("button", { name: "More, Alert after" }).click();
	await expect(
		main.getByRole("group", { name: "Alert after" }),
	).toContainText("35 min");
	await shot(page, "health-14-settings");
});

test("plans PrEP on demand with a meet", async ({ page }) => {
	await start(page, {
		demand: medicine("prepOnDemand", "PrEP", { left: 20 }),
		blue: medicine("erection", "Cialis"),
	});
	await seedJournal(page, {
		people: [{ id: "leo", name: "Leo" }],
		plans: [
			{
				...{ id: "plan", people: ["leo"], at: NOW + 20 * HOUR },
				...{ time: "time", agreed: ["Bareback"] },
			},
		],
	});
	await openHealth(page, "Today");
	const prep = here(page).getByRole("article", { name: "PrEP" });
	await expect(prep).toContainText("PrEP, 2 pills");
	await expect(prep).toContainText("Leo");
	await shot(page, "health-15-planned");
	await prep.getByRole("button", { name: "Taken" }).click();
	await expect(prep).toHaveCount(0);

	await page
		.locator('main:not([inert]) [data-slot="inbox-tabs"]')
		.getByRole("button", { name: "Meets" })
		.click();
	await page.getByRole("button", { name: /Leo/ }).first().click();
	await page.getByRole("button", { name: "Change" }).first().click();
	const plan = page.locator('[data-slot="plan-health"]');
	await expect(plan.getByLabel("PrEP on demand")).toBeChecked();
	await plan.getByLabel(/Cialis/).click();
	await expect(plan).toContainText("dangerous together");
	await plan.scrollIntoViewIfNeeded();
	await shot(page, "health-16-plan");
});
