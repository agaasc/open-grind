import { expect, type Page, test } from "@playwright/test";

import {
	DEMO_CONVERSATION,
	DEMO_CONVERSATION_ID,
	installTauriShim,
	openGrid,
} from "./support/app";
import { seedPreferences } from "./support/app-data";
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

/** Whom the demo is signed in as. */
const OWN_PROFILE = 123_456_000;
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

test.beforeEach(async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await page.addInitScript(
		([id, own]) => {
			if (sessionStorage.getItem("chats") !== null) return;
			const at = Date.now();
			const him = id
				.split(":")
				.map(Number)
				.find((one) => one !== own)!;
			const line = (text: string, mine: boolean, minutes: number) => ({
				...{ id: `line-${minutes}`, at: at - minutes * 60_000 },
				...{ mine, text },
			});
			const chat = {
				...{ kind: "chat", id, name: "Theo", profileId: him },
				...{ photo: null, lastActivity: at, headAt: at, syncedTo: at },
				...{ olderKey: null, complete: true },
				messages: [
					line("Tomorrow at 10?", false, 1),
					line("I'm down", false, 2),
					line("wanna meet?", true, 3),
					line("hey", true, 4),
				],
			};
			sessionStorage.setItem(
				"chats",
				JSON.stringify([[`chat:${id}`, JSON.stringify(chat)]]),
			);
		},
		[DEMO_CONVERSATION_ID, OWN_PROFILE] as const,
	);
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
	await expect(names(page, "prospects-unknown").first()).toHaveText("Henry");
	await expect(
		here(page).locator('[data-slot="prospects-unknown"]'),
	).toContainText("We both want it");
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

/** One of those in the demo grid, as a stranger with a few words of his. */
const KNOWN = 123_456_489;
const details = (given: Record<string, unknown>) => ({
	details: {
		[KNOWN]: {
			...{ given, at: {}, declined: [], name: "James", photo: null },
		},
	},
});

test("shows how well someone fits what he is into", async ({ page }) => {
	await seedPreferences(page, {
		preferences: details({
			...{ displayName: "James", sexualPosition: 5 },
			profileTags: ["bb", "kissing", "pits"],
			meetAt: [2],
		}),
	});
	await seedJournal(page, {
		people: [
			{
				...{ id: "james", profileId: KNOWN, name: "James" },
				...{ step: "both", stepAt: Date.now() },
			},
			{ id: "noah", name: "Noah", step: "like", stepAt: 1 },
		],
	});
	await openGrid(page);
	await openMeets(page, "Next");
	await page.getByRole("link", { name: "What I’m into" }).click();
	const set = async (name: string, by: number) => {
		const slider = page.getByRole("slider", {
			name: new RegExp(`^${name}$`, "i"),
		});
		await slider.focus();
		for (let step = 0; step < Math.abs(by); step++)
			await page.keyboard.press(by > 0 ? "ArrowRight" : "ArrowLeft");
		await page.waitForTimeout(100);
	};
	await set("Vers Top", 1);
	await set("Bareback", 2);
	await set("Condoms", -2);
	await set("He can host", 1);
	await set("Within 5 km", 1);
	await shot(page, "into-1");
	const search = page.getByRole("searchbox");
	for (const tag of ["Kissing", "Pits"]) {
		await search.fill(tag);
		await set(tag, 1);
	}
	await search.fill("");
	await page.goBack();
	const james = here(page).locator(
		'[data-slot="prospects"] [data-slot="meets-person"]',
	);
	await expect(james).toContainText("88%");
	await expect(james).toContainText("Bareback, Vers Top");
	await expect(
		here(page).locator('[data-slot="prospects-unknown"]'),
	).toContainText("Not enough known yet, 2");
	await shot(page, "into-2-next");

	await page.getByRole("link", { name: "Browse", exact: true }).click();
	const tile = here(page).locator(`a[href="/profile/${KNOWN}"]`).first();
	await expect(tile.locator('[data-slot="match"]')).toHaveText("88%");
	await shot(page, "into-3-browse");
	await tile.click();
	const fit = here(page).locator('[data-slot="fit"]').first();
	await expect(fit).toContainText("7 of 8");
	await expect(fit).toContainText("Can’t host");
	await fit.scrollIntoViewIfNeeded();
	await shot(page, "into-4-profile");
});

test("plans a meet, asks after it, logs it and learns from it", async ({
	page,
}) => {
	const now = Date.now();
	await seedPreferences(page, {
		preferences: details({ displayName: "James" }),
	});
	await seedJournal(page, {
		people: [
			{
				...{ id: "james", profileId: KNOWN, name: "James" },
				...{ step: "both", stepAt: now },
			},
			{ id: "marco", name: "Marco" },
		],
		plans: [
			{
				...{ id: "past", people: ["james"], at: now - 20 * HOUR },
				...{ time: "time", place: "His place" },
				agreed: ["Bareback", "Rimming"],
			},
			{
				...{ id: "old", people: ["marco"], at: now - 90 * HOUR },
				...{ time: "time", outcome: "noShow" },
			},
		],
	});
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await openGrid(page);
	const scheduled = () =>
		page.evaluate(
			() => (window as unknown as { __reminders?: unknown }).__reminders,
		);
	await openMeets(page, "Next");
	const ask = here(page).locator('[data-slot="did-you-meet"]');
	await expect(ask).toContainText("Did you meet James?");
	await shot(page, "plan-1-ask");
	await ask.getByRole("button", { name: "Yes" }).click();
	const editor = page.getByRole("dialog", { name: "How was it?" });
	await expect(
		editor.getByRole("button", { name: "Bareback", exact: true }),
	).toHaveAttribute("aria-pressed", "true");
	await editor.getByRole("button", { name: "5 of 5 stars" }).click();
	await editor.getByText("What we did").click();
	await editor.getByRole("button", { name: "I bottomed" }).click();
	await editor.getByRole("button", { name: "Save" }).click();
	const fill = page.getByRole("dialog", { name: "Add to his profile?" });
	await expect(fill).toContainText("Top");
	await expect(fill).toContainText("Can host");
	await shot(page, "plan-2-fill");
	await fill.getByRole("checkbox").last().click();
	await fill.getByRole("button", { name: "Add 3" }).click();
	await expect(fill).toBeHidden();
	await expect(ask).toHaveCount(0);

	await page.getByRole("button", { name: "Plan a meet" }).click();
	const planner = page.getByRole("dialog", { name: "Plan a meet" });
	await planner.getByRole("button", { name: "Add people" }).click();
	await planner
		.getByRole("list")
		.getByRole("button", { name: "Marco" })
		.click();
	await planner.getByRole("button", { name: "Done" }).click();
	await planner.getByRole("button", { name: "Tomorrow" }).click();
	await planner.getByLabel("Time", { exact: true }).fill("22:00");
	await planner.getByRole("button", { name: "His place" }).click();
	await planner.getByRole("textbox", { name: "Address" }).fill("Example 1");
	await planner.getByRole("button", { name: "Add", exact: true }).click();
	await planner.getByRole("searchbox").fill("kissing");
	await planner
		.getByRole("button", { name: "Kissing", exact: true })
		.first()
		.click();
	await shot(page, "plan-3-editor");
	await expect(
		planner.getByRole("switch", { name: "Remind me 1 hour before" }),
	).toBeChecked();
	await planner.getByRole("button", { name: "Save" }).click();
	await expect(planner).toBeHidden();
	const plan = here(page).locator('[data-slot="plan"]');
	await expect(plan).toContainText("Tomorrow, 10:00 PM");
	await expect(plan).toContainText("Kissing");
	await shot(page, "plan-4-next");
	await expect
		.poll(scheduled)
		.toMatchObject([
			{ title: "Marco at 10:00 PM", body: "His place, in 1 hour" },
			{ title: "Did you meet Marco?" },
		]);

	await plan.click();
	const summary = page.getByRole("dialog", { name: "Marco" });
	await expect(summary).toContainText("Cancelled once");
	await expect(summary).toContainText("Example 1");
	await shot(page, "plan-5-summary");
	await summary.getByRole("button", { name: "Change plan" }).click();
	const change = page.getByRole("dialog", { name: "Change plan" });
	await change.getByRole("button", { name: "Change", exact: true }).click();
	await change.getByRole("button", { name: "30 min" }).click();
	await change.getByRole("textbox", { name: "My own text" }).fill("Dentist");
	await shot(page, "plan-6-own-text");
	await change.getByRole("button", { name: "Save" }).click();
	await expect
		.poll(scheduled)
		.toMatchObject([{ title: "Dentist", body: "" }, { title: "Dentist" }]);
	await summary.getByRole("button", { name: "Cancel meet" }).click();
	await expect(plan).toHaveCount(0);
	await expect.poll(scheduled).toEqual([]);
	expect(uncaught).toEqual([]);
});

test("suggests a plan and a step from what they wrote", async ({ page }) => {
	await seedJournal(page, {});
	await openGrid(page);
	await page.evaluate((href) => {
		const link = document.createElement("a");
		link.href = href;
		document.body.append(link);
		link.click();
		link.remove();
	}, DEMO_CONVERSATION);
	const card = here(page).locator('[data-slot="chat-suggestions"]');
	await expect(card).toContainText("He wrote “Tomorrow at 10?”. Plan it?");
	await shot(page, "chat-1-plan");
	await card.getByRole("button", { name: "Plan", exact: true }).click();
	const planner = page.getByRole("dialog", { name: "Plan a meet" });
	await expect(
		planner.getByRole("button", { name: "Tomorrow" }),
	).toHaveAttribute("aria-pressed", "true");
	await expect(planner.getByLabel("Time", { exact: true })).toHaveValue(
		"22:00",
	);
	await page.keyboard.press("Escape");
	await card.getByRole("button", { name: "No", exact: true }).click();
	await expect(card).toContainText("Do you both want it?");
	await shot(page, "chat-2-both");
	await card.getByRole("button", { name: "Yes" }).click();
	await expect(card).toHaveCount(0);
});

test("knows someone again, and says who of them is online", async ({
	page,
}) => {
	const phones = {
		[KNOWN]: {
			...{ number: "+447700900123", name: "James", photo: null, at: 1 },
		},
	};
	await seedPreferences(page, { preferences: { phones } });
	await seedJournal(page, {
		people: [
			{ id: "marco", name: "Marco", phone: "07700 900123" },
			{
				...{ id: "alex", profileId: KNOWN, name: "Alex" },
				verdict: "again",
			},
		],
		meetings: [
			{ id: "1", at: Date.now() - 35 * DAY, people: ["alex"] },
			{ id: "2", at: Date.now() - 36 * DAY, people: ["marco"] },
		],
	});
	await openGrid(page);
	await openMeets(page, "Met");
	const online = here(page).locator('[data-slot="online-again"]');
	await expect(online).toContainText("Alex is online");
	await expect(online).toContainText("Want again, 1 month ago");
	await shot(page, "again-1-online");
	await online.getByRole("button", { name: "Not now" }).click();
	await expect(online).toHaveCount(0);

	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await here(page).locator(`a[href="/profile/${KNOWN}"]`).first().click();
	const same = here(page).locator('[data-slot="is-this-him"]').first();
	await expect(same).toContainText("Is this Marco?");
	await same.scrollIntoViewIfNeeded();
	await shot(page, "again-2-same");
	await same.getByRole("button", { name: "Yes" }).click();
	await expect(same).toHaveCount(0);
	await expect(here(page).first()).toContainText("Met 2 times");
});

test("everyone has one name and one picture everywhere", async ({ page }) => {
	const PIXEL =
		"/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=";
	const profileId = 100_001;
	await seedPreferences(page, {
		preferences: {
			details: {
				[profileId]: {
					given: {
						displayName: "Stavros",
						picture: {
							...{ face: PIXEL, full: PIXEL },
							...{ crop: { x: 0.5, y: 0.5, zoom: 1 } },
						},
					},
					...{ at: {}, declined: [], name: null, photo: null },
				},
			},
		},
	});
	const at = Date.now() - DAY;
	await seedJournal(page, {
		people: [
			{ id: "s", name: "", profileId, verdict: "never" },
			{ id: "p", name: "Petros", profileId: 987_654 },
		],
		meetings: [{ id: "m", at, people: ["s", "p"], stars: 2 }],
		plans: [{ id: "n", people: ["s"], at: Date.now() + DAY, time: "time" }],
	});
	await openGrid(page);
	await openMeets(page, "Next");
	const plan = here(page).locator('[data-slot="plan"]');
	await expect(plan).toContainText("Stavros");
	await expect(plan.locator('img[src^="data:"]')).toBeVisible();
	await plan.click();
	const person = page.locator('[data-slot="plan-person"]');
	await expect(person).toContainText("Stavros");
	await page.keyboard.press("Escape");

	await openMeets(page, "Met");
	const row = here(page)
		.locator('[data-slot="private-people"] [data-slot="meets-person"]')
		.filter({ hasText: "Stavros" });
	await expect(row.locator('img[src^="data:"]')).toBeVisible();
	await shot(page, "names-1-list");
	const search = here(page).getByRole("searchbox");
	await search.fill("stavr");
	await expect(names(page, "private-people")).toHaveText(["Stavros"]);
	await search.fill("");
	await row.getByRole("link").click();

	await expect(
		here(page).getByRole("heading", { level: 2 }).first(),
	).toHaveText("Stavros");
	const linked = here(page).locator('[data-slot="linked-profile"]');
	await expect(linked).toContainText("Stavros");
	await expect(linked.locator('img[src^="data:"]')).toBeVisible();
	await expect(here(page).getByText("Petros").first()).toBeVisible();
	await shot(page, "names-2-details");

	// A new name counts everywhere at once.
	await here(page).getByLabel("Name", { exact: true }).fill("Stavros K");
	await here(page).getByRole("button", { name: "Save", exact: true }).click();
	await expect(linked).toContainText("Stavros K");
	await linked.getByRole("link", { name: "Open profile" }).click();
	await expect(here(page).getByText("Stavros K").first()).toBeVisible();
});

test("offers every tag once, whatever it is called", async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await seedJournal(page, {
		plans: [
			{
				...{ id: "p", people: ["leo"], at: Date.now() + 3 * HOUR },
				...{ time: "time", agreed: ["Pits", "Armpits"] },
			},
		],
		people: [{ id: "leo", name: "Leo" }],
		settings: {
			tagGroups: [
				{ name: "Action", tags: ["I bottomed", "Bottoming", "Oral"] },
				{ name: "Kink", tags: ["Armpits", "pits", "Feet", "🦶 Feet"] },
			],
		},
	});
	await openGrid(page);
	await openMeets(page, "Next");
	await page.getByRole("button", { name: /Leo/ }).first().click();
	await page.getByRole("button", { name: "Change" }).first().click();
	const agreed = page.getByRole("group", { name: "What we agreed" });
	await expect(agreed.getByRole("button")).toHaveText(["Pits"]);
	await agreed
		.locator("..")
		.getByRole("button", { name: "Add", exact: true })
		.click();
	const search = page.getByRole("searchbox", { name: "Search tags…" });
	const found = page
		.getByRole("group", { name: "Search tags…" })
		.getByRole("button");
	await search.fill("e");
	await expect(found.first()).toBeVisible();
	const names = (await found.allInnerTexts()).map((name) =>
		name.toLowerCase(),
	);
	expect(new Set(names).size).toBe(names.length);
	await search.fill("feet");
	await expect(found).toHaveText(["Feet"]);
	await search.fill("pits");
	await expect(found).toHaveCount(0);
	await search.fill("bottom");
	await expect(found).toHaveText(["I bottomed"]);
});
