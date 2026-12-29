import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { installChatCacheShim } from "./support/chat-cache";
import { openMeets, seedJournal } from "./support/meets";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/${name}.png` });
}
const here = (page: Page) => page.locator("main:not([inert])");
const names = (page: Page, slot: string) =>
	here(page).locator(
		`[data-slot="${slot}"] [data-slot="meets-person"] [translate="no"].truncate`,
	);

const DAY = 24 * 60 * 60_000;

test.beforeEach(async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installChatCacheShim(page);
	const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#456"/><circle cx="48" cy="40" r="20" fill="#cde"/></svg>`;
	await page.route(/ogmedia/, (route) =>
		route.fulfill({ contentType: "image/svg+xml", body: picture }),
	);
});

test("has whom he met, wants to meet and said no to", async ({ page }) => {
	const now = Date.now();
	await seedJournal(page, {
		people: [
			{ id: "alex", name: "Alex", verdict: "again" },
			{ id: "ben", name: "Ben", verdict: "regular" },
			{ id: "dan", name: "Daniel" },
			{ id: "oscar", name: "Oscar", relation: "dating" },
			{ id: "nick", name: "Nick" },
			{ id: "henry", name: "Henry", step: "both", stepAt: now },
			{ id: "noah", name: "Noah", step: "like", stepAt: now - DAY },
			{
				...{ id: "paul", name: "Paul" },
				no: { by: "him", reason: "politeNo", at: now - DAY },
			},
			{
				...{ id: "tim", name: "Tim" },
				no: { by: "me", reason: "notMyType", at: now - 2 * DAY },
			},
		],
		meetings: [
			{ id: "1", at: now - 35 * DAY, people: ["alex"], stars: 5 },
			{ id: "2", at: now - 3 * DAY, people: ["ben"], stars: 4 },
			{ id: "3", at: now - 60_000, people: ["dan"] },
			{
				...{ id: "4", at: now - 10 * DAY, people: ["oscar"] },
				what: ["date", "sex"],
			},
			{
				...{ id: "5", at: now - 5 * DAY, people: ["nick"] },
				...{ what: ["hi"], place: "Gym" },
			},
		],
	});
	await openGrid(page);
	await openMeets(page, "Next");
	await expect(names(page, "prospects").first()).toHaveText("Henry");
	await expect(here(page).locator('[data-slot="prospects"]')).toContainText(
		"We both want it",
	);
	await shot(page, "meets-1-next");

	await openMeets(page, "Met");
	const met = here(page).locator('[data-slot="meets"]');
	await expect(met.locator('[data-slot="meets-numbers"]')).toContainText(
		"regulars",
	);
	await expect(names(page, "not-met")).toHaveText(["Alex"]);
	await shot(page, "meets-2-met");
	const people = names(page, "private-people");
	await expect(people).toHaveText([
		...["Daniel", "Ben", "Nick", "Oscar", "Alex"],
	]);
	await met.getByRole("button", { name: "Change" }).click();
	await page.getByRole("button", { name: "One week more" }).click();
	await page.getByRole("button", { name: "One week more" }).click();
	await expect(page.getByRole("dialog")).toContainText("6 weeks");
	await page.getByRole("button", { name: "Done" }).click();
	await expect(met.locator('[data-slot="not-met"]')).toHaveCount(0);
	await met.getByRole("button", { name: "Said hi", exact: true }).click();
	await expect(people).toHaveText(["Nick"]);
	await met.getByRole("button", { name: "All", exact: true }).click();
	await met.getByRole("button", { name: "Rate" }).click();
	const editor = page.getByRole("dialog");
	await editor.getByRole("button", { name: "4 of 5 stars" }).click();
	await editor.getByRole("button", { name: "Bareback" }).click();
	await editor.getByRole("button", { name: "Never again" }).click();
	await shot(page, "meets-3-rate");
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(met.getByRole("button", { name: "Rate" })).toHaveCount(0);
	await met.getByRole("button", { name: "Calendar" }).click();
	await expect(met.locator('[data-slot="meeting-calendar"]')).toBeVisible();
	await shot(page, "meets-4-calendar");
	await met.getByRole("button", { name: "List", exact: true }).click();

	await openMeets(page, "No");
	await expect(names(page, "meets-no")).toHaveText(["Paul", "Tim"]);
	await shot(page, "meets-5-no");
	await met.getByRole("button", { name: "I said no", exact: true }).click();
	await expect(names(page, "meets-no")).toHaveText(["Tim"]);
	await names(page, "meets-no").click();
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("Details");
	await shot(page, "meets-6-person");
	await page.goBack();
	await expect(names(page, "meets-no")).toHaveText(["Tim"]);
});

test("moves what an earlier version saved, after a backup", async ({
	page,
}) => {
	await seedJournal(page, {
		raw: [
			{
				...{ kind: "person", id: "old", profileId: null, name: "Leo" },
				...{ status: "met", statusAt: 5, createdAt: 1, updatedAt: 5 },
			},
			{
				...{ kind: "meeting", id: "m", type: "hookup" },
				...{ at: Date.now() - DAY, people: ["old"], stars: 3 },
				did: { me: ["Bottoming"], him: ["Oral"], both: ["Kiss"] },
				...{ createdAt: 1, updatedAt: 5 },
			},
		],
	});
	await openGrid(page);
	const asked = () =>
		page.evaluate(
			() =>
				(window as unknown as { __backupAsked?: unknown })
					.__backupAsked,
		);
	await openMeets(page, "Met");
	await names(page, "private-people").first().click();
	await expect(here(page).first()).toContainText("I bottomed, Oral, Kiss");
	await shot(page, "meets-moved");
	await expect.poll(asked, { timeout: 30_000 }).toMatchObject({
		media: false,
		vault: false,
	});
});

test("locks again when he leaves the tab, if he wants that", async ({
	page,
}) => {
	await seedJournal(page, { settings: { lockWhen: "tab" } });
	await openGrid(page);
	await openMeets(page, "Next");
	await page.getByRole("link", { name: "Settings", exact: true }).click();
	await expect(
		page.getByRole("button", { name: "Leaving the tab" }),
	).toHaveAttribute("aria-pressed", "true");
	await page.goBack();
	const parts = page.getByRole("group", { name: "Parts of Meets" });
	await expect(parts).toBeVisible();
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await page.locator('nav a[href="/chat"]').click();
	const locked = here(page).locator('[data-slot="meets-locked"]');
	await expect(locked).toBeVisible();
	await locked.getByRole("button").click();
	await expect(parts).toBeVisible();
});
