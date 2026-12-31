import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { leaveDetails, openDetails } from "./support/details";
import { installChatCacheShim } from "./support/chat-cache";
import { installPhotoVaultShim } from "./support/photo-vault";
import { installPrivateHistoryShim } from "./support/private-history";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/${name}.png` });
}

const here = (page: Page) => page.locator("main:not([inert])");
const card = (page: Page) =>
	page.locator('main:not([inert]) [data-slot="private-history"]');
const title = (page: Page, name: string) =>
	page.getByRole("heading", { level: 1, name, exact: true });

/** Waits until the screens stopped sliding. */
async function expectTitle(page: Page, name: string) {
	await expect(title(page, name)).toBeVisible();
	await expect(page.locator("nav h1")).toHaveCount(1);
	await page.waitForTimeout(400);
}

async function openAppSettings(page: Page) {
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/app"]').click();
	await expectTitle(page, "App Settings");
}

async function holdTitle(page: Page, ms = 3300) {
	const box = (await page.locator("nav h1").boundingBox())!;
	await page.mouse.move(box.x + 20, box.y + box.height / 2);
	await page.mouse.down();
	await page.waitForTimeout(ms);
	await page.mouse.up();
}

/** The third page of the inbox, which asks for Face ID by itself. */
async function openMeets(page: Page, part?: "Next" | "Met" | "No") {
	await page.locator('nav a[href="/chat"]').click();
	const tabs = here(page).locator('[data-slot="inbox-tabs"]');
	await tabs.getByRole("button", { name: "Meets" }).click();
	if (part === undefined) return;
	const parts = page.getByRole("group", { name: "Parts of Meets" });
	await parts.getByRole("button", { name: part, exact: true }).click();
}

async function openChats(page: Page) {
	await page.locator('nav a[href="/chat"]').click();
	await here(page)
		.locator('[data-slot="inbox-tabs"]')
		.getByRole("button", { name: "Chats" })
		.click();
}

async function openMeetsSettings(page: Page) {
	await openMeets(page, "Next");
	await page.getByRole("link", { name: "Settings", exact: true }).click();
	await expectTitle(page, "Meets");
}

async function turnOn(page: Page) {
	await openMeets(page);
	await here(page).getByRole("button", { name: "Turn on" }).click();
	await expect(page.locator('[data-slot="recovery-code"]')).toContainText(
		"ABCD",
	);
	await shot(page, "private-1-code");
	await page.getByRole("button", { name: "I saved it" }).click();
	await expect(
		page.getByRole("group", { name: "Parts of Meets" }),
	).toBeVisible();
	await page.waitForTimeout(300);
}

const marks = (page: Page) =>
	page.getByRole("switch", { name: "Marks", exact: true });

async function openFirstProfile(page: Page, further = 0) {
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	const tile = page.locator('a[href^="/profile/"]').nth(4 + further);
	await tile.click();
	await statusButton(page).waitFor();
	await page.waitForTimeout(600);
}

const statusButton = (page: Page) =>
	page.locator('main:not([inert]) [data-slot="status-button"]').first();

async function holdStatus(page: Page) {
	await statusButton(page).dispatchEvent("contextmenu", {
		button: 2,
	});
	if (!(await page.getByRole("menu").isVisible())) {
		const box = (await statusButton(page).boundingBox())!;
		const session = await page.context().newCDPSession(page);
		const point = { x: box.x + 20, y: box.y + 20 };
		await session.send("Input.dispatchTouchEvent", {
			type: "touchStart",
			touchPoints: [point],
		});
		await page.waitForTimeout(700);
		await session.send("Input.dispatchTouchEvent", {
			type: "touchEnd",
			touchPoints: [],
		});
	}
	await expect(page.getByRole("menu")).toBeVisible();
}

/** Taps something in the menu of the star, which stays open for a chip. */
async function choose(page: Page, name: string | RegExp) {
	const chip = page.getByRole("menuitem", {
		name,
		...(typeof name === "string" && { exact: true }),
	});
	await chip.scrollIntoViewIfNeeded();
	await chip.click();
	await page.waitForTimeout(400);
	if (await page.getByRole("menu").isVisible())
		await page.keyboard.press("Escape");
	await expect(page.getByRole("menu")).toHaveCount(0);
}

const editorOf = (page: Page) =>
	page.getByRole("dialog", { name: "How was it?" });

const openPeople = (page: Page) => openMeets(page, "Met");
const peopleIn = (page: Page) =>
	here(page).locator(
		'[data-slot="private-people"] [data-slot="meets-person"]',
	);

test.beforeEach(async ({ page }) => {
	await installTauriShim(page, { platform: "ios" });
	await installChatCacheShim(page);
	await installPrivateHistoryShim(page);
	await installPhotoVaultShim(page);
	const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#456"/><circle cx="48" cy="40" r="20" fill="#cde"/></svg>`;
	await page.route(/ogmedia/, (route) =>
		route.fulfill({ contentType: "image/svg+xml", body: picture }),
	);
	await openGrid(page);
});

/** A real finger never keeps still. */
async function holdWithFinger(
	page: Page,
	at: { x: number; y: number },
	ms: number,
) {
	const session = await page.context().newCDPSession(page);
	const touch = (type: "touchStart" | "touchMove", drift: number) =>
		session.send("Input.dispatchTouchEvent", {
			type,
			touchPoints: [{ x: at.x + drift, y: at.y + drift }],
		});
	await touch("touchStart", 0);
	for (let drift = 1; drift <= 20; drift++) {
		await page.waitForTimeout(ms / 20);
		await touch("touchMove", drift);
	}
	await session.send("Input.dispatchTouchEvent", {
		type: "touchEnd",
		touchPoints: [],
	});
}

test("brings the marks back by holding, and the tab stays as it was", async ({
	page,
}) => {
	const me = page.locator('[data-slot="navbar-me"]');
	const box = (await me.boundingBox())!;
	const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	// Before there is a journal nothing happens.
	await holdWithFinger(page, middle, 2400);
	await page.waitForTimeout(500);
	await expect(page).not.toHaveURL(/settings/);
	await expect(page.getByText("Marks are back")).toHaveCount(0);

	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await choose(page, "Want again");
	await page.goBack();
	const badge = page.locator(
		'main:not([inert]) a[href^="/profile/"] [data-slot="private-status"]',
	);
	await expect(badge.first()).toBeVisible();
	await openMeetsSettings(page);
	await shot(page, "private-2-settings");
	await marks(page).click();
	const locked = page.locator('[data-slot="meets-locked"]');
	await expect(locked).toContainText("Meets is locked");
	await shot(page, "meets-locked");
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await expect(
		here(page).locator('a[href^="/profile/"]').first(),
	).toBeVisible();
	await expect(badge).toHaveCount(0);
	// The tab opens without them.
	await openMeets(page, "Met");
	await expect(peopleIn(page)).toHaveCount(1);
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await expect(badge).toHaveCount(0);

	await holdWithFinger(page, middle, 2400);
	await expect(page.getByText("Marks are back")).toBeVisible();
	await expect(badge.first()).toBeVisible();
	await openAppSettings(page);
	await holdTitle(page);
	await expectTitle(page, "App Settings");
});

test("sets statuses, logs a meeting, and hides all of it", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await turnOn(page);
	await openFirstProfile(page);

	await holdStatus(page);
	await shot(page, "private-3-menu");
	await choose(page, "Maybe");
	await expect(card(page).first()).toContainText("No meets yet");

	await card(page)
		.first()
		.getByRole("button", { name: "Log a meet" })
		.click();
	const editor = editorOf(page);
	await editor.getByRole("button", { name: "Bareback" }).click();
	await editor.getByRole("button", { name: "4 of 5 stars" }).click();
	await editor.getByText("What we did").click();
	await editor.getByRole("button", { name: "I topped" }).click();
	await editor.getByRole("button", { name: "Oral" }).click();
	await editor.getByRole("button", { name: "Hotel" }).click();
	await shot(page, "private-4-editor");
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	await page.getByRole("button", { name: "Not now" }).click();
	const shown = card(page).first();
	await expect(shown).toContainText("Met 1 time");
	await expect(shown).toContainText("Bareback");
	await expect(shown).toContainText("I topped, Oral");
	await shown.scrollIntoViewIfNeeded();
	await shot(page, "private-5-card");

	await page.goBack();
	const badge = page.locator(
		'a[href^="/profile/"] [data-slot="private-status"]',
	);
	await expect(badge.first()).toHaveAttribute("data-status", "met");
	await shot(page, "private-7-grid");
	await openFirstProfile(page);

	await holdStatus(page);
	await page.getByRole("menuitem", { name: "He said no" }).click();
	await page.getByRole("button", { name: "Ghosted me" }).click();
	await shot(page, "private-6-reason");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(shown).toContainText("He said no, Ghosted me");
	await expect(shown).toContainText("Met 1 time");
	await page.goBack();
	// Nobody who is a no shows in Browse.
	await expect(badge).toHaveCount(0);
	await openFirstProfile(page);
	await holdStatus(page);
	await choose(page, "Want again");
	await page.goBack();

	expect(uncaught).toEqual([]);
});

test("needs the recovery code once Face ID has changed", async ({ page }) => {
	await turnOn(page);
	await openMeetsSettings(page);
	await marks(page).click();
	const locked = page.locator('[data-slot="meets-locked"]');
	await expect(locked).toContainText("Meets is locked");
	await page.evaluate(() => {
		(
			window as unknown as { __faceId: { answers: string } }
		).__faceId.answers = "keyLost";
	});
	await locked
		.getByRole("button", { name: "Unlock with biometrics" })
		.click();
	await expect(page.getByText("Recovery Code Needed")).toBeVisible();
	const field = page.getByRole("textbox", { name: "Recovery code" });
	await field.fill("WRONG");
	await page.getByRole("button", { name: "Open" }).click();
	await expect(
		page.getByText("This recovery code is not right"),
	).toBeVisible();
	await field.fill("0110-ABCD-EFGH-JKMN-PQRS-TVWX");
	await page.getByRole("button", { name: "Open" }).click();
	await expect(
		page.getByRole("group", { name: "Parts of Meets" }),
	).toBeVisible();
});

test("lists people, group meetings, and the calendar", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await choose(page, "Maybe");
	await expect(card(page).first()).toContainText("No meets yet");

	await page.goBack();
	await openPeople(page);
	const people = peopleIn(page);
	await expect(people).toHaveCount(1);

	await page
		.getByRole("button", { name: "Add someone not on Grindr" })
		.click();
	await page.getByRole("textbox", { name: "Name" }).fill("Dan");
	await page.getByRole("button", { name: "Save" }).click();
	await expectTitle(page, "Details");
	const looks = page.getByRole("group", { name: "Looks" });
	await expect(looks.getByRole("button")).toHaveCount(7);
	await looks.getByRole("button", { name: "Very handsome" }).click();
	await expect(
		looks.getByRole("button", { name: "Very handsome" }),
	).toHaveAttribute("aria-pressed", "true");
	await shot(page, "people-looks");
	await page
		.locator('main:not([inert]) [data-slot="private-meetings"]')
		.getByRole("button", { name: "Log a meet" })
		.click();
	const editor = editorOf(page);
	await editor.getByRole("button", { name: "Condom", exact: true }).click();
	await editor.getByRole("button", { name: "5 of 5 stars" }).click();
	await editor.getByRole("button", { name: "Add people" }).click();
	await editor.getByRole("list").getByRole("button").first().click();
	await editor.getByRole("button", { name: "One more" }).click();
	await editor.getByRole("button", { name: "One more" }).click();
	await page.waitForTimeout(300);
	await editor.getByRole("region", { name: "With" }).scrollIntoViewIfNeeded();
	await shot(page, "people-2-picker");
	await editor.getByRole("button", { name: "Done" }).click();
	await editor.getByText("What we did").click();
	await editor.getByRole("button", { name: "Kiss" }).click();
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	const details = page.locator("main.screen-nav-host:not([inert])");
	await expect(details).toContainText("with 2 more people");
	await shot(page, "people-3-person");

	const album = details.locator('[data-slot="private-album"]');
	await album.scrollIntoViewIfNeeded();
	const chooser = page.waitForEvent("filechooser");
	await album.getByRole("button", { name: "Add" }).click();
	await page.getByRole("button", { name: "From Photos" }).click();
	await (
		await chooser
	).setFiles(
		["a.png", "b.png"].map((name) => ({
			name,
			mimeType: "image/png",
			buffer: Buffer.from(name),
		})),
	);
	const open = album.getByRole("button", { name: /^Open item/ });
	await expect(open).toHaveCount(2);
	await shot(page, "album-1");
	await open.last().click();
	await expect(page.locator(".pswp--open")).toBeVisible();
	await page.waitForTimeout(500);
	await shot(page, "album-2-open");
	await page.keyboard.press("Escape");
	await expect(page.locator(".pswp")).toHaveCount(0);
	await album.getByRole("button", { name: "Edit" }).click();
	await album
		.getByRole("button", { name: /^Delete item/ })
		.first()
		.click();
	await expect(page.locator('[data-slot="shown-with"]')).toBeVisible();
	await shot(page, "album-3-photo");
	await page.getByRole("button", { name: "Delete", exact: true }).click();
	await page.getByRole("button", { name: "Delete everywhere" }).click();
	await expect(open).toHaveCount(1);

	const change = details.getByRole("button", { name: "Change his picture" });
	await change.scrollIntoViewIfNeeded();
	await change.click();
	const sheet = page.getByRole("dialog", { name: "His picture" });
	const newPhoto = page.waitForEvent("filechooser");
	await sheet.getByRole("button", { name: "New photo" }).click();
	await (
		await newPhoto
	).setFiles({
		name: "c.png",
		mimeType: "image/png",
		buffer: Buffer.from("c.png"),
	});
	await expect(sheet).toHaveCount(0);
	await change.click();
	await expect(
		sheet.getByRole("button", { name: "Use photo 2" }),
	).toHaveAttribute("aria-pressed", "true");
	await page.waitForTimeout(400);
	await shot(page, "picture-1-sheet");
	await sheet.getByRole("button", { name: "Use photo 1" }).click();
	await expect(sheet).toHaveCount(0);
	await page.waitForTimeout(400);
	await shot(page, "picture-2-person");

	await page.goBack();
	await expect(people).toHaveCount(2);
	await shot(page, "people-4-list");
	await page.getByRole("searchbox", { name: /Search names/ }).fill("dan");
	await expect(people).toHaveCount(1);
	await page.getByRole("searchbox", { name: /Search names/ }).fill("");

	await page.getByRole("button", { name: "Calendar" }).click();
	const calendar = here(page).locator('[data-slot="meets"]');
	await expect(calendar).toContainText("1 meet this month");
	await shot(page, "people-5-calendar");
	const all = calendar.locator('[data-slot="all-meetings"]');
	await expect(all).toContainText("All meets, 1");
	await here(page)
		.locator('[data-slot="meets"]')
		.getByRole("button", { name: "Date", exact: true })
		.click();
	await expect(calendar).toContainText("0 meets this month");
	await expect(all).toHaveCount(0);
	await page.getByRole("button", { name: "Sex", exact: true }).click();
	await expect(all).toContainText("All meets, 1");
	await page.getByRole("button", { name: "Previous month" }).click();
	await expect(calendar).toContainText("0 meets this month");
	expect(uncaught).toEqual([]);
});

test("logs a date, sex or both, and says hi with one tap", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await shot(page, "relation-0-top");
	await page
		.getByRole("menuitem", { name: "Acquaintance" })
		.scrollIntoViewIfNeeded();
	await shot(page, "relation-1-menu");
	await choose(page, "Friend");
	await expect(card(page).first()).toContainText("Friend");
	await holdStatus(page);
	await choose(page, "Said hi today");
	await expect(card(page).first()).toContainText("Said hi");
	await shot(page, "relation-2-card");

	await holdStatus(page);
	await choose(page, "Log a meet");
	const editor = editorOf(page);
	const what = (name: string) =>
		editor
			.getByRole("group", { name: "What was it?" })
			.getByRole("button", { name });
	await expect(what("Said hi")).toHaveCount(0);
	await editor.getByRole("button", { name: "Condom", exact: true }).click();
	await shot(page, "kinds-1-sex");
	await what("Date").click();
	await what("Sex").click();
	await expect(editor.getByText("Condom", { exact: true })).toHaveCount(0);
	// One of them has to be left.
	await what("Date").click();
	await expect(what("Date")).toHaveAttribute("aria-pressed", "true");
	await editor.getByText("What we did").click();
	await editor.getByRole("button", { name: "Coffee" }).click();
	await editor.getByRole("button", { name: "Add your own" }).first().click();
	await editor.getByRole("textbox", { name: "Add your own" }).fill("Museum");
	await editor.getByRole("button", { name: "Add", exact: true }).click();
	await expect(
		editor.getByRole("button", { name: "Museum" }),
	).toHaveAttribute("aria-pressed", "true");
	await shot(page, "kinds-2-date");
	await what("Sex").click();
	// It is still there from before.
	await expect(
		editor.getByRole("button", { name: "Condom", exact: true }),
	).toHaveAttribute("aria-pressed", "true");
	await editor
		.getByRole("group", { name: "Meet him again?" })
		.getByRole("button", { name: "Regular" })
		.click();
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	const fill = page.getByRole("dialog", { name: "Add to his profile?" });
	await fill.getByRole("button", { name: "Not now" }).click();
	const shown = card(page).first();
	await expect(shown).toContainText("Coffee, Museum");
	await expect(shown).toContainText("Met 1 time");
	await expect(shown).toContainText("Regular");
	await shot(page, "kinds-3-card");

	await shown
		.getByRole("button", { name: /^Edit meet/ })
		.filter({ hasText: "Said hi" })
		.click();
	const edit = page.getByRole("dialog", { name: "Edit meet" });
	await expect(edit.getByRole("button", { name: /stars/ })).toHaveCount(0);
	await edit.getByRole("button", { name: "Gym" }).click();
	await shot(page, "kinds-4-hi");
	await edit.getByRole("button", { name: "Save" }).click();
	await expect(shown).toContainText("Gym");

	await page.goBack();
	const tiles = page.locator(
		'main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/"]',
	);
	await expect(tiles.nth(5)).toBeVisible();
	await page.waitForTimeout(500);
	await page.getByRole("button", { name: "Journal", exact: true }).click();
	const sheet = page.getByRole("dialog", { name: "Journal" });
	await sheet.getByRole("button", { name: "Friend", exact: true }).click();
	await shot(page, "relation-3-filter");
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(tiles).toHaveCount(1);
});

test("notes what someone is into, only while the journal is open", async ({
	page,
}) => {
	await turnOn(page);
	await openMeetsSettings(page);
	await page.goBack();
	await page.getByRole("link", { name: "What I’m into" }).click();
	await expectTitle(page, "What I’m into");
	for (const name of [/^feet$/i, /^bondage$/i, /^pits$/i]) {
		const slider = page.getByRole("slider", { name });
		await slider.focus();
		await page.keyboard.press("ArrowRight");
		await expect(slider).toHaveAttribute("aria-valuetext", "Like");
	}
	await shot(page, "taste-1-kinks");
	await openFirstProfile(page);
	const profile = page.locator("main:not([inert])").filter({
		has: page.locator('[data-slot="profile-status-row"]'),
	});
	const details = await openDetails(page);
	await details.locator('[data-slot="tastes-likes"]').click();
	const sheet = page.getByRole("dialog", { name: /into\?/ });
	await sheet.getByRole("button", { name: "Likes Feet" }).click();
	await sheet.getByRole("button", { name: "Likes Massage" }).click();
	await sheet.getByRole("button", { name: "Doesn’t like Bareback" }).click();
	await shot(page, "taste-2-sheet");
	await sheet.getByRole("textbox").fill("Leather jackets");
	await sheet.getByRole("button", { name: "Add" }).click();
	await sheet.getByRole("button", { name: "Done" }).click();
	await details
		.locator('[data-slot="tastes-dislikes"]')
		.scrollIntoViewIfNeeded();
	await shot(page, "taste-3-details");
	await leaveDetails(page);
	await expect(profile).toContainText("Leather jackets");
	await expect(profile.getByLabel("Your kink too")).toHaveCount(1);
	await expect(profile).toContainText("Doesn’t like");
	await profile.getByText("Leather jackets").scrollIntoViewIfNeeded();
	await shot(page, "taste-3-profile");
	await page.goBack();
	const tiles = page.locator(
		'main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/"]',
	);
	await expect(tiles.nth(5)).toBeVisible();
	await page.waitForTimeout(500);
	await page.getByRole("button", { name: "All filters" }).click();
	const filters = page.getByRole("dialog", { name: "Filters" });
	await expect(filters.getByText("Tags", { exact: true })).toBeVisible();
	// What he adds belongs to the profile, there are no notes beside it.
	await expect(page.getByText(/My notes|my kinks/)).toHaveCount(0);
	await shot(page, "taste-4-filter");
	await page.getByRole("button", { name: "Apply" }).click();
	await expect(tiles.nth(5)).toBeVisible();

	await openMeetsSettings(page);
	await marks(page).click();
	await expect(page.locator('[data-slot="meets-locked"]')).toBeVisible();
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await tiles.nth(4).click();
	await expect(
		page.locator('main:not([inert]) [data-slot="profile-status-row"]'),
	).toBeVisible();
	await expect(profile).not.toContainText("Leather jackets");
});

test("shows what he keeps of someone right on the profile", async ({
	page,
}) => {
	const href = await page
		.locator('a[href^="/profile/"]')
		.nth(4)
		.getAttribute("href");
	const profileId = Number(href!.split("/").at(-1));
	await page.evaluate(async (from) => {
		const { __TAURI_INTERNALS__: native } = window as unknown as {
			__TAURI_INTERNALS__: {
				invoke: (cmd: string, args?: unknown) => Promise<unknown>;
			};
		};
		const others = native.invoke;
		native.invoke = (cmd, args) =>
			cmd === "vault_known_load"
				? Promise.resolve(
						JSON.stringify([
							["g", { origins: ["1"], profileId: from }],
						]),
					)
				: others(cmd, args);
		for (const [id, owner] of [
			["mine", from],
			["other", 5],
		] as const) {
			const group = {
				...{ id, source: "received", title: null, person: "Max" },
				profileId: owner,
			};
			const item = {
				...{ kind: "photo", id, updatedAt: 1, savedAt: 1, group },
				...{ media: [{ id }], type: "photo", origin: id },
			};
			await native.invoke("photo_vault_write", {
				record: `photo:${id}`,
				content: JSON.stringify(item),
			});
		}
	}, profileId);
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await choose(page, "Maybe");
	await expect(card(page).first()).toBeVisible();
	await page.goBack();
	await openPeople(page);
	await peopleIn(page).locator("a").click();
	const details = page.locator("main.screen-nav-host:not([inert])");
	const album = details.locator('[data-slot="private-album"]');
	const chooser = page.waitForEvent("filechooser");
	await album.getByRole("button", { name: "Add" }).click();
	await page.getByRole("button", { name: "From Photos" }).click();
	await (
		await chooser
	).setFiles([
		{ name: "a.png", mimeType: "image/png", buffer: Buffer.from("a") },
	]);
	await expect(album.getByRole("button", { name: /^Open item/ })).toHaveCount(
		1,
	);
	await details.getByRole("link", { name: "Open profile" }).click();
	const own = here(page).locator('[data-slot="own-media"]').first();
	const pictures = own.getByRole("button", { name: /^Their photo/ });
	await expect(pictures).toHaveCount(1);
	await own.scrollIntoViewIfNeeded();
	await shot(page, "own-1-locked");
	await own.getByRole("button", { name: /^Show \d+ from the vault/ }).click();
	await expect(pictures).toHaveCount(2);
	await expect(own).toContainText("Vault");
	await shot(page, "own-2-all");
	await pictures.last().click();
	await expect(page.locator(".pswp--open")).toBeVisible();
	await page.waitForTimeout(500);
	await page.keyboard.press("Escape");
	await expect(page.locator(".pswp")).toHaveCount(0);
});

test("finds who a meeting was with, among the chats of that day", async ({
	page,
}) => {
	await page.evaluate(() => {
		const { __TAURI_INTERNALS__: native } = window as unknown as {
			__TAURI_INTERNALS__: {
				invoke: (cmd: string, args?: unknown) => Promise<unknown>;
			};
		};
		const others = native.invoke;
		const now = Date.now();
		const chat = (id: number, name: string, minutes: number) => ({
			account: 42,
			record: {
				...{ kind: "chat", id: `42:${id}`, name, profileId: id },
				...{
					photo: null,
					lastActivity: now,
					headAt: now,
					syncedTo: now,
				},
				...{ olderKey: null, complete: true },
				messages: [0, 1].map((index) => ({
					id: `${id}:${index}`,
					at: now - (minutes + index) * 60_000,
					mine: index === 0,
					text: "See you",
				})),
			},
		});
		const held = [chat(700001, "Marco", 45), chat(700002, "Nico", 20)];
		native.invoke = (cmd, args) =>
			cmd === "old_chats_load"
				? Promise.resolve(
						new TextEncoder().encode(JSON.stringify(held)).buffer,
					)
				: others(cmd, args);
	});
	await turnOn(page);
	await openPeople(page);
	await page
		.getByRole("button", { name: "Add someone not on Grindr" })
		.click();
	await page.getByRole("textbox", { name: "Name" }).fill("Someone");
	await page.getByRole("button", { name: "Save" }).click();
	await expectTitle(page, "Details");
	await page.waitForTimeout(500);
	const details = page.locator("main.screen-nav-host:not([inert])");
	await details.getByRole("button", { name: "Log a meet" }).click();
	const editor = editorOf(page);
	await editor.getByRole("button", { name: "Add people" }).click();
	await editor.getByRole("button", { name: "One more" }).click();
	await editor.getByRole("button", { name: "Who was it?" }).click();
	const inside = editor.locator('[data-slot="who-was-it"]');
	await inside.scrollIntoViewIfNeeded();
	await shot(page, "who-1-editor");
	await inside.getByRole("button", { name: /Marco/ }).click();
	await expect(
		editor.getByRole("button", { name: "Remove Marco" }),
	).toBeVisible();
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	await shot(page, "who-2-person");
	await details.getByRole("button", { name: "Who was it?" }).click();
	const sheet = page.getByRole("dialog", { name: "Who was it?" });
	const people = sheet.locator("li");
	await expect(people.filter({ hasText: "Nico" })).toHaveCount(1);
	// He was there too, so it can not have been him.
	await expect(people.filter({ hasText: "Marco" })).toHaveCount(0);
	await shot(page, "who-3-list");
	await sheet.getByRole("button", { name: "Also the day before" }).click();
	await sheet.getByRole("button", { name: /Nico/ }).click();
	await expect(sheet).toBeHidden();
	await expect(
		details.getByRole("link", { name: /Open .*profile/ }),
	).toBeVisible();
	await expect(
		details.getByRole("button", { name: "Who was it?" }),
	).toHaveCount(0);
});

test("marks someone who gets blocked as not interesting", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	const profile = page.locator("main:not([inert])");
	await profile.getByRole("button", { name: "Profile menu" }).first().click();
	await page.getByRole("menuitem", { name: "Block user" }).click();
	await page.waitForTimeout(1000);
	await openMeets(page, "No");
	const list = here(page).locator('[data-slot="meets-blocked"]');
	await expect(list.first()).toContainText("You blocked him");
	await shot(page, "blocked-status");
});

test("filters the grid by the history", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await choose(page, "Dating");
	await page.goBack();
	const tiles = page.locator(
		'main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/"]',
	);
	await expect(tiles.nth(5)).toBeVisible();
	await page.waitForTimeout(500);
	const history = page.getByRole("button", { name: "Journal", exact: true });
	await history.click();
	const sheet = page.getByRole("dialog", { name: "Journal" });
	await sheet.getByRole("button", { name: "Dating" }).click();
	await shot(page, "filter-1-sheet");
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(tiles).toHaveCount(1);
	await shot(page, "filter-2-grid");
	await page.getByRole("button", { name: "Clear filter" }).click();
	await expect(tiles.nth(5)).toBeVisible();

	await openChats(page);
	await page
		.getByRole("toolbar", { name: /onversation|nbox|hat/ })
		.getByRole("button", { name: "Journal", exact: true })
		.click();
	await sheet.getByRole("button", { name: "Dating" }).click();
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(
		page.locator('main:not([inert]) [data-slot="history-filter-end"]'),
	).toBeVisible();
	await shot(page, "filter-4-inbox");
});

test("leaves a no out of Browse, and greys him out in the chats", async ({
	page,
}) => {
	await turnOn(page);
	const sayNo = async () => {
		await holdStatus(page);
		await page.getByRole("menuitem", { name: "I said no" }).click();
		await page.getByRole("button", { name: "Skip" }).click();
		await expect(card(page).first()).toContainText("I said no");
		await page.goBack();
	};
	await openFirstProfile(page);
	const id = new URL(page.url()).pathname.split("/").pop();
	await sayNo();
	const him = page.locator(
		`main:not([inert]) [data-slot="grid-cells"] a[href="/profile/${id}"]`,
	);
	await expect(him).toHaveCount(0);
	const sheet = page.getByRole("dialog", { name: "Journal" });
	const history = page.getByRole("button", { name: "Journal", exact: true });
	await history.click();
	await expect(sheet.getByRole("switch")).toHaveCount(0);
	await sheet.getByRole("button", { name: "I said no" }).click();
	await shot(page, "hide-1-sheet");
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(him).toBeVisible();

	await openChats(page);
	const rows = page.locator(
		'main:not([inert]) [data-slot="conversation-row"]',
	);
	await expect(rows.nth(1)).toBeVisible();
	await rows.first().locator('a[href^="/profile/"]').click();
	await statusButton(page).waitFor();
	await page.waitForTimeout(600);
	await sayNo();
	await expect(rows.first()).toContainText("I said no");
	await shot(page, "hide-2-grey");
	const all = await rows.count();
	await page
		.getByRole("toolbar", { name: "Conversation filters" })
		.getByRole("button", { name: "Journal", exact: true })
		.click();
	const hide = sheet.getByRole("switch", { name: "Hide who I said no to" });
	await expect(hide).not.toBeChecked();
	await hide.click();
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(rows).toHaveCount(all - 1);
	await shot(page, "hide-3-chats");
});

test("notes a prospect and finds him by it", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await choose(page, "We both want it");
	await expect(card(page).first()).toContainText("We both want it");
	await page.goBack();
	const tiles = page.locator(
		'main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/"]',
	);
	await expect(tiles.nth(5)).toBeVisible();
	await page.waitForTimeout(1500);
	await page.getByRole("button", { name: "Journal", exact: true }).click();
	const sheet = page.getByRole("dialog", { name: "Journal" });
	await sheet.getByRole("button", { name: "Prospects" }).click();
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(tiles).toHaveCount(1);
	await shot(page, "prospects-grid");
});

test("assigns a profile to someone who is in the journal", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await choose(page, "Maybe");
	await expect(card(page).first()).toBeVisible();
	await page.goBack();
	await openPeople(page);
	await page
		.getByRole("button", { name: "Add someone not on Grindr" })
		.click();
	await page.getByRole("textbox", { name: "Name" }).fill("Marco Milan");
	await page.getByRole("button", { name: "Save" }).click();
	await expectTitle(page, "Details");
	await page.waitForTimeout(500);
	// With a status he is linked, so there is nothing to choose.
	await openFirstProfile(page);
	await expect(card(page).first()).toBeVisible();
	await expect(page.getByText("Already in my journal")).toHaveCount(0);
	await holdStatus(page);
	await expect(page.getByText("Already in my journal")).toHaveCount(0);
	await shot(page, "link-0-linked");
	await page.keyboard.press("Escape");
	await page.goBack();
	await openFirstProfile(page, 1);
	await holdStatus(page);
	await shot(page, "link-1-menu");
	await page.getByRole("menuitem", { name: /Already in my journal/ }).click();
	const people = page.locator('[data-slot="journal-people"]');
	await page.waitForTimeout(400);
	await shot(page, "link-2-choose");
	await people.getByRole("button", { name: /Marco Milan/ }).click();
	await expect(page.getByText("He is linked to this profile")).toBeVisible();
	await holdStatus(page);
	await choose(page, "Friend");
	await expect(card(page).first()).toContainText("Friend");
	await shot(page, "link-3-card");
});

test("links someone by the ID of a profile", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	const id = /profile\/(\d+)/.exec(page.url())?.[1] ?? "";
	await page.goBack();
	await openPeople(page);
	await page
		.getByRole("button", { name: "Add someone not on Grindr" })
		.click();
	await page.getByRole("textbox", { name: "Name" }).fill("Marco Milan");
	await page.getByRole("button", { name: "Save" }).click();
	await expectTitle(page, "Details");
	await page.getByRole("button", { name: "Link a profile" }).click();
	const search = page.getByRole("textbox", { name: "Name or profile ID" });
	const found = page.locator('[data-slot="profile-by-id"]');
	await search.fill(` ${id} `);
	await expect(found).toContainText(`Profile ID ${id}`);
	await page.waitForTimeout(700);
	await shot(page, "by-id-1");
	await found.getByRole("button", { name: "Link this profile" }).click();
	const details = page.locator("main.screen-nav-host:not([inert])");
	await expect(
		details.getByRole("link", { name: /Open.*profile/i }),
	).toHaveAttribute("href", `/profile/${id}`);
	await shot(page, "by-id-2");
});

test("fills the number of someone in the journal from the contacts", async ({
	page,
}) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await page.evaluate(() => {
		const internals = (
			window as unknown as {
				__TAURI_INTERNALS__: {
					invoke: (cmd: string, args?: unknown) => Promise<unknown>;
				};
			}
		).__TAURI_INTERNALS__;
		const next = internals.invoke;
		internals.invoke = (cmd, args) =>
			cmd === "contact_number_pick"
				? Promise.resolve("(070) 174 06-33")
				: next(cmd, args);
	});
	await turnOn(page);
	await openPeople(page);
	await page
		.getByRole("button", { name: "Add someone not on Grindr" })
		.click();
	await page.getByRole("textbox", { name: "Name" }).fill("Dan");
	await page.getByRole("button", { name: "Save" }).click();
	const phone = page.locator('main:not([inert]) [data-slot="person-phone"]');
	await phone.scrollIntoViewIfNeeded();
	await expect(phone).toContainText("Add phone number");
	await shot(page, "10-journal");
	await phone.getByRole("button", { name: "Choose from Contacts" }).click();
	const sheet = page.getByRole("dialog");
	await expect(sheet.getByRole("textbox")).toHaveValue("070 174 0633");
	await sheet.getByRole("button", { name: "Save", exact: true }).click();
	await sheet.getByRole("textbox", { name: "Country code" }).fill("46");
	await sheet.getByRole("button", { name: "Save", exact: true }).click();
	await expect(phone).toContainText("+46 701 740 633");
	await shot(page, "11-journal-saved");
	expect(uncaught).toEqual([]);
});

test("shows the mark in Interest, and never touches the favorite", async ({
	page,
}) => {
	const asked: string[] = [];
	page.on("request", (request) => asked.push(request.url()));
	await turnOn(page);
	const here = page.locator("main:not([inert])");
	await page
		.getByRole("link", { name: /^Interest/ })
		.first()
		.click();
	for (const [tab, choice, mark] of [
		["Taps", "Regular", "again"],
		["Views", "Never again", "never"],
	] as const) {
		await page
			.getByRole("tab", { name: tab })
			.or(page.getByRole("link", { name: tab, exact: true }))
			.first()
			.click();
		const person = here.locator('a[href^="/profile/"]:visible').first();
		await expect(person).toBeVisible();
		await page.waitForTimeout(700);
		const href = await person.getAttribute("href");
		await person.click();
		await statusButton(page).waitFor();
		await page.waitForTimeout(600);
		const label = await statusButton(page).getAttribute("aria-label");
		await holdStatus(page);
		await choose(page, choice);
		expect(await statusButton(page).getAttribute("aria-label")).toBe(label);
		await page.goBack();
		await expect(
			here
				.locator(
					`a[href="${href}"] [data-slot="private-status"]:visible`,
				)
				.first(),
		).toHaveAttribute("data-status", mark);
		await shot(page, `mark-${mark}`);
	}
});

test("is there again after every start, until it is turned off", async ({
	page,
}) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await choose(page, "Maybe");
	await page.goBack();
	const badge = page.locator(
		'main:not([inert]) a[href^="/profile/"] [data-slot="private-status"]',
	);
	await expect(badge.first()).toBeVisible();
	const restart = async () => {
		await page.evaluate(() =>
			(
				window as unknown as { __keepJournal: () => void }
			).__keepJournal(),
		);
		await openGrid(page);
	};
	// Face ID would say no, and nobody asks it.
	await page.addInitScript(() => {
		if (sessionStorage.getItem("no-face") !== null)
			(
				window as unknown as { __faceId: { answers: string } }
			).__faceId.answers = "cancelled";
	});
	await page.evaluate(() => sessionStorage.setItem("no-face", "1"));
	await restart();
	await expect(badge.first()).toBeVisible();
	await page.evaluate(() => {
		sessionStorage.removeItem("no-face");
		(
			window as unknown as { __faceId: { answers: string } }
		).__faceId.answers = "yes";
	});
	await openMeetsSettings(page);
	await marks(page).click();
	await expect(page.locator('[data-slot="meets-locked"]')).toBeVisible();
	await restart();
	await page.waitForTimeout(1500);
	await expect(badge).toHaveCount(0);
	expect(
		await page.evaluate(() => localStorage.getItem("shown-at-start")),
	).toBeNull();
	// Held again, it is back, and stays after the next start.
	await openAppSettings(page);
	await holdTitle(page);
	await expect(page.getByText("Marks are back")).toBeVisible();
	await restart();
	await expect(badge.first()).toBeVisible();

	await openMeetsSettings(page);
	const enhanced = page.getByRole("switch", {
		name: "Marks off when the app closes",
	});
	await enhanced.click();
	await enhanced.scrollIntoViewIfNeeded();
	await expect(enhanced).toBeChecked();
	await shot(page, "always-2-enhanced");
	await restart();
	await page.waitForTimeout(1500);
	await expect(badge).toHaveCount(0);
});

test("shows in the journal who is linked to a profile", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await choose(page, "Maybe");
	await expect(card(page).first()).toBeVisible();
	await page.goBack();
	await openPeople(page);
	const main = page.locator("main.screen-nav-host:not([inert])");
	await page
		.getByRole("button", { name: "Add someone not on Grindr" })
		.click();
	await page.getByRole("textbox", { name: "Name" }).fill("Dan");
	await page.getByRole("button", { name: "Save" }).click();
	await expectTitle(page, "Details");
	const none = main.locator('[data-slot="no-linked-profile"]');
	await expect(none).toContainText("No profile linked");
	await expect(
		none.getByRole("button", { name: "Link a profile" }),
	).toBeVisible();
	await shot(page, "linked-1-none");
	await page.goBack();
	const people = peopleIn(page);
	await expect(people).toHaveCount(2);
	const linked = people.filter({
		has: page.locator('[data-slot="link-mark"]'),
	});
	const dan = people.filter({ hasText: "Dan" });
	await expect(dan).toContainText("No profile linked");
	await shot(page, "linked-2-list");
	await page.getByRole("button", { name: "Without a profile" }).click();
	await expect(people).toHaveCount(1);
	await expect(dan).toHaveCount(1);
	await here(page)
		.getByRole("group", { name: "Filters" })
		.getByRole("button", { name: "All", exact: true })
		.click();
	await linked
		.or(people)
		.filter({ hasNotText: "Dan" })
		.getByRole("link")
		.click();
	await expectTitle(page, "Details");
	const profile = main.locator('[data-slot="linked-profile"]');
	await expect(profile).toContainText(/ m|km/);
	await shot(page, "linked-3-card");
	await expect(profile.getByRole("link", { name: "Chat" })).toHaveAttribute(
		"href",
		/^\/chat\/\d+:\d+$/,
	);
	await profile.getByRole("link", { name: "Open profile" }).click();
	await expect(page).toHaveURL(/\/profile\/\d+/);
	expect(uncaught).toEqual([]);
});
