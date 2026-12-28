import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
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

async function turnOn(page: Page) {
	await openAppSettings(page);
	await holdTitle(page);
	await page.getByRole("button", { name: "Turn on" }).click();
	await expect(page.locator('[data-slot="recovery-code"]')).toContainText(
		"ABCD",
	);
	await shot(page, "private-1-code");
	await page.getByRole("button", { name: "I saved it" }).click();
	await expectTitle(page, "Private App Settings");
}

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

test("opens only from a long hold on the title", async ({ page }) => {
	await openAppSettings(page);
	await expect(page.getByText("Private")).toHaveCount(0);
	await holdTitle(page, 1500);
	await expectTitle(page, "App Settings");
	await holdTitle(page);
	await expectTitle(page, "Private App Settings");
	await shot(page, "private-0-intro");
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

test("opens from the whole title bar with a drifting finger", async ({
	page,
}) => {
	await openAppSettings(page);
	const bar = (await page.locator("nav:has(h1)").boundingBox())!;
	await holdWithFinger(
		page,
		{ x: bar.x + bar.width - 60, y: bar.y + bar.height - 24 },
		2400,
	);
	await expectTitle(page, "Private App Settings");
});

test("opens from holding the own photo, which a tap does not", async ({
	page,
}) => {
	const me = page.locator('[data-slot="navbar-me"]');
	const box = (await me.boundingBox())!;
	const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	await holdWithFinger(page, middle, 2400);
	await expectTitle(page, "Private App Settings");
	await page.goto("/");
	await me.click();
	await expect(page).toHaveURL(/\/settings$/);
});

test("sets statuses, logs a meeting, and hides all of it", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await turnOn(page);
	await shot(page, "private-2-settings");
	await openFirstProfile(page);

	await holdStatus(page);
	await shot(page, "private-3-menu");
	await page.getByRole("menuitem", { name: /^Met/ }).click();
	await expect(card(page).first()).toContainText("No meetings yet");

	await card(page)
		.first()
		.getByRole("button", { name: "Add meeting" })
		.click();
	const editor = page.getByRole("dialog", { name: "Add Meeting" });
	await editor.getByRole("button", { name: "No condom" }).click();
	await editor.getByRole("button", { name: "4 of 5 stars" }).click();
	await editor.getByRole("button", { name: "Topping" }).click();
	await editor.getByRole("tab", { name: /He did/ }).click();
	await editor.getByRole("button", { name: "Oral" }).click();
	await editor.getByRole("button", { name: "Hotel" }).click();
	await shot(page, "private-4-editor");
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	const shown = card(page).first();
	await expect(shown).toContainText("Met 1 time");
	await expect(shown).toContainText("No condom");
	await expect(shown).toContainText("I did Topping");
	await expect(shown).toContainText("He did Oral");
	await shown.scrollIntoViewIfNeeded();
	await shot(page, "private-5-card");

	await holdStatus(page);
	await page.getByRole("menuitem", { name: /^He’s not interested/ }).click();
	await page.getByRole("button", { name: "Ghosted me" }).click();
	await shot(page, "private-6-reason");
	await page.getByRole("button", { name: "Save" }).click();
	await expect(shown).toContainText("He’s not interested");
	await expect(shown).toContainText("Met 1 time");

	await page.goBack();
	const badge = page.locator(
		'a[href^="/profile/"] [data-slot="private-status"]',
	);
	await expect(badge.first()).toHaveAttribute("data-status", "notIntoMe");
	await shot(page, "private-7-grid");

	await openAppSettings(page);
	await holdTitle(page);
	await page.getByRole("switch").first().click();
	await expectTitle(page, "App Settings");
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await expect(badge).toHaveCount(0);
	await shot(page, "private-8-hidden");

	await openAppSettings(page);
	await holdTitle(page);
	await expectTitle(page, "Private App Settings");
	await page.getByRole("link", { name: "Browse", exact: true }).click();
	await expect(badge.first()).toBeVisible();
	expect(uncaught).toEqual([]);
});

test("needs the recovery code once Face ID has changed", async ({ page }) => {
	await turnOn(page);
	await page.getByRole("switch").first().click();
	await expectTitle(page, "App Settings");
	await page.evaluate(() => {
		(
			window as unknown as { __faceId: { answers: string } }
		).__faceId.answers = "keyLost";
	});
	await holdTitle(page);
	await expect(page.getByText("Recovery Code Needed")).toBeVisible();
	const field = page.getByRole("textbox", { name: "Recovery code" });
	await field.fill("WRONG");
	await page.getByRole("button", { name: "Open" }).click();
	await expect(
		page.getByText("This recovery code is not right"),
	).toBeVisible();
	await field.fill("0110-ABCD-EFGH-JKMN-PQRS-TVWX");
	await page.getByRole("button", { name: "Open" }).click();
	await expect(page.getByRole("switch").first()).toBeVisible();
});

test("lists people, group meetings, and the calendar", async ({ page }) => {
	const uncaught: string[] = [];
	page.on("pageerror", (error) => uncaught.push(error.message));
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await page.getByRole("menuitem", { name: /^Met/ }).click();
	await expect(card(page).first()).toContainText("No meetings yet");

	await page.goBack();
	await page.getByRole("link", { name: "Me", exact: true }).click();
	const link = page.locator('a[href="/settings/history"]');
	await link.waitFor();
	await page.waitForTimeout(500);
	await shot(page, "people-1-me");
	await link.click();
	await expectTitle(page, "People I Met");
	const people = page.locator('[data-slot="private-people"] a');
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
		.getByRole("button", { name: "Add meeting" })
		.click();
	const editor = page.getByRole("dialog", { name: "Add Meeting" });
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
	await expect(editor.getByRole("tab", { name: /They did/ })).toBeVisible();
	await editor.getByRole("button", { name: "Kiss" }).click();
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	const details = page.locator("main:not([inert])");
	await expect(details).toContainText("with 2 more people");
	await shot(page, "people-3-person");

	const album = details.locator('[data-slot="private-album"]');
	await album.scrollIntoViewIfNeeded();
	const chooser = page.waitForEvent("filechooser");
	await album.getByRole("button", { name: "Add" }).click();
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
	await album.getByRole("button", { name: "Delete" }).click();
	const remove = album.getByRole("button", { name: /^Delete item/ });
	await remove.first().click();
	await page
		.getByRole("alertdialog")
		.getByRole("button", { name: "Delete" })
		.click();
	await expect(remove).toHaveCount(1);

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
	await expectTitle(page, "People I Met");
	await expect(people).toHaveCount(2);
	await shot(page, "people-4-list");
	await page.getByRole("searchbox", { name: /Search names/ }).fill("dan");
	await expect(people).toHaveCount(1);
	await page.getByRole("searchbox", { name: /Search names/ }).fill("");

	await page.getByRole("link", { name: "Calendar" }).click();
	await expectTitle(page, "Calendar");
	await expect(details).toContainText("1 meeting this month");
	await shot(page, "people-5-calendar");
	const all = details.locator('[data-slot="all-meetings"]');
	await expect(all).toContainText("All meetings, 1");
	await page.getByRole("button", { name: "Dates", exact: true }).click();
	await expect(details).toContainText("0 meetings this month");
	await expect(all).toHaveCount(0);
	await page.getByRole("button", { name: "Hookups", exact: true }).click();
	await expect(all).toContainText("All meetings, 1");
	await page.getByRole("button", { name: "Previous month" }).click();
	await expect(details).toContainText("0 meetings this month");
	expect(uncaught).toEqual([]);
});

test("logs a date and a hi without sexual details", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await page.getByRole("menuitem", { name: /^Met/ }).click();
	const add = card(page).first().getByRole("button", { name: "Add meeting" });
	await add.click();
	const editor = page.getByRole("dialog", { name: "Add Meeting" });
	const type = (name: string) =>
		editor
			.getByRole("group", { name: "What was it?" })
			.getByRole("button", { name });
	await editor.getByRole("button", { name: "Condom", exact: true }).click();
	await shot(page, "kinds-1-hookup");
	await type("Date").click();
	await expect(editor.getByText("Condom", { exact: true })).toHaveCount(0);
	await expect(editor.getByText("Topping")).toHaveCount(0);
	await editor.getByRole("button", { name: "Coffee" }).click();
	await editor.getByRole("button", { name: "Add your own" }).click();
	await editor.getByRole("textbox", { name: "Add your own" }).fill("Museum");
	await editor.getByRole("button", { name: "Add", exact: true }).click();
	await expect(
		editor.getByRole("button", { name: "Museum" }),
	).toHaveAttribute("aria-pressed", "true");
	await shot(page, "kinds-2-date");
	// Going back finds what was chosen before.
	await type("Hookup").click();
	await expect(
		editor.getByRole("button", { name: "Condom", exact: true }),
	).toHaveAttribute("aria-pressed", "true");
	await type("Date").click();
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	await expect(card(page).first()).toContainText("Coffee, Museum");
	await expect(card(page).first()).not.toContainText("Condom");

	await add.click();
	await type("Said hi").click();
	await expect(editor.getByRole("button", { name: /stars/ })).toHaveCount(0);
	await editor.getByRole("button", { name: "Gym" }).click();
	await shot(page, "kinds-3-hi");
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	await expect(card(page).first()).toContainText("Met 1 time");

	await add.click();
	await editor.getByRole("button", { name: "Condom", exact: true }).click();
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	const row = card(page)
		.first()
		.getByRole("button", { name: /^Edit meeting/ });
	await row.filter({ hasText: "Condom" }).click();
	const edit = page.getByRole("dialog", { name: "Edit Meeting" });
	await edit.getByRole("button", { name: "Said hi" }).click();
	await edit.getByRole("button", { name: "Save" }).click();
	const warning = page.getByRole("alertdialog");
	await expect(warning).toContainText("Delete the hookup details?");
	await warning.getByRole("button", { name: "Cancel" }).click();
	await edit.getByRole("button", { name: "Hookup" }).click();
	await page.keyboard.press("Escape");
});

test("knows friends, partners, and exes, and logs a meeting from the star", async ({
	page,
}) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await shot(page, "relation-0-top");
	await page
		.getByRole("menuitem", { name: "Friend", exact: true })
		.scrollIntoViewIfNeeded();
	await shot(page, "relation-1-menu");
	await page.getByRole("menuitem", { name: "Friend", exact: true }).click();
	await expect(card(page).first()).toContainText("Friend");
	await holdStatus(page);
	await page.getByRole("menuitem", { name: /^Log a meeting/ }).click();
	const editor = page.getByRole("dialog", { name: "Add Meeting" });
	await editor.getByRole("button", { name: "Said hi" }).click();
	await editor.getByRole("button", { name: "Save" }).click();
	await expect(editor).toBeHidden();
	await expect(card(page).first()).toContainText("Only said hi so far");
	await shot(page, "relation-2-card");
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
	await page.getByRole("button", { name: "My kinks" }).click();
	const kinks = page.getByRole("group", { name: "My kinks" });
	for (const name of ["Feet", "Bondage", "Armpits"])
		await kinks.getByRole("button", { name, exact: true }).click();
	await shot(page, "taste-1-kinks");
	await page.keyboard.press("Escape");
	await openFirstProfile(page);
	const profile = page
		.locator("main:not([inert])")
		.filter({ has: page.locator('[data-slot="edit-details"]') });
	const details = page.getByRole("dialog", { name: /^Details of/ });
	await profile.locator('[data-slot="edit-details"]').click();
	await details.getByRole("button", { name: /^Likes/ }).click();
	const sheet = page.getByRole("dialog", { name: /into\?/ });
	await sheet.getByRole("button", { name: "Likes Feet" }).click();
	await sheet.getByRole("button", { name: "Likes Massage" }).click();
	await sheet.getByRole("button", { name: "Doesn’t like Bareback" }).click();
	await shot(page, "taste-2-sheet");
	await sheet.getByRole("textbox").fill("Leather jackets");
	await sheet.getByRole("button", { name: "Add" }).click();
	await sheet.getByRole("button", { name: "Done" }).click();
	await details.locator('[data-slot="tastes-rows"]').scrollIntoViewIfNeeded();
	await shot(page, "taste-3-details");
	await details.getByRole("button", { name: "Done", exact: true }).click();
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

	await openAppSettings(page);
	await holdTitle(page);
	await expectTitle(page, "Private App Settings");
	await page.getByRole("switch").first().click();
	await expectTitle(page, "App Settings");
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
	await page.getByRole("menuitem", { name: /^Met/ }).click();
	await expect(card(page).first()).toBeVisible();
	await page.goBack();
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/history"]').click();
	await page.locator('[data-slot="private-people"] a').click();
	const details = page.locator("main:not([inert])");
	const album = details.locator('[data-slot="private-album"]');
	const chooser = page.waitForEvent("filechooser");
	await album.getByRole("button", { name: "Add" }).click();
	await (
		await chooser
	).setFiles([
		{ name: "a.png", mimeType: "image/png", buffer: Buffer.from("a") },
	]);
	await expect(album.getByRole("button", { name: /^Open item/ })).toHaveCount(
		1,
	);
	await details.getByRole("link", { name: "Open profile" }).click();
	const own = details.locator('[data-slot="own-media"]');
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
	await page.goBack();
	await page.goBack();
	await page.locator('a[href="/settings/history"]').click();
	await expectTitle(page, "People I Met");
	await page
		.getByRole("button", { name: "Add someone not on Grindr" })
		.click();
	await page.getByRole("textbox", { name: "Name" }).fill("Someone");
	await page.getByRole("button", { name: "Save" }).click();
	await expectTitle(page, "Details");
	await page.waitForTimeout(500);
	const details = page.locator("main:not([inert])");
	await details.getByRole("button", { name: "Add meeting" }).click();
	const editor = page.getByRole("dialog", { name: "Add Meeting" });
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
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/history"]').click();
	const people = page.locator('[data-slot="private-people"]');
	await expect(people.locator("a")).toHaveCount(1);
	await expect(people.locator('[data-status="notForMe"]')).toBeVisible();
	await shot(page, "blocked-status");
});

test("filters the grid by the history", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await page.getByRole("menuitem", { name: /^Dating/ }).click();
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

	await page.locator('nav a[href="/chat"]').click();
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

test("hides whom he is not interested in, in the grid and the chats", async ({
	page,
}) => {
	await turnOn(page);
	const notInterested = async () => {
		await holdStatus(page);
		await page
			.getByRole("menuitem", { name: /^I’m not interested/ })
			.click();
		await page.getByRole("dialog").getByRole("button").first().click();
		await page.keyboard.press("Escape");
		await page.goBack();
	};
	await openFirstProfile(page);
	const id = new URL(page.url()).pathname.split("/").pop();
	await notInterested();
	const him = page.locator(
		`main:not([inert]) [data-slot="grid-cells"] a[href="/profile/${id}"]`,
	);
	await expect(him).toBeVisible();
	const sheet = page.getByRole("dialog", { name: "Journal" });
	const hide = sheet.getByRole("switch", { name: /^Hide people I/ });
	await page.getByRole("button", { name: "Journal", exact: true }).click();
	await expect(
		sheet.getByRole("switch", { name: /^Hide people not/ }),
	).not.toBeChecked();
	await hide.click();
	await shot(page, "hide-1-sheet");
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(him).toHaveCount(0);

	await page.locator('nav a[href="/chat"]').click();
	const rows = page.locator(
		'main:not([inert]) [data-slot="conversation-row"]',
	);
	await expect(rows.nth(1)).toBeVisible();
	await rows.first().locator('a[href^="/profile/"]').click();
	await statusButton(page).waitFor();
	await page.waitForTimeout(600);
	await notInterested();
	await expect(rows.nth(1)).toBeVisible();
	const all = await rows.count();
	await page
		.getByRole("toolbar", { name: "Conversation filters" })
		.getByRole("button", { name: "Journal", exact: true })
		.click();
	await expect(hide).not.toBeChecked();
	await hide.click();
	await sheet.getByRole("button", { name: "Apply" }).click();
	await expect(rows).toHaveCount(all - 1);
	await shot(page, "hide-2-chats");
});

test("marks someone as a prospective meet and finds him by it", async ({
	page,
}) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await shot(page, "prospective-1-menu");
	await page.getByRole("menuitem", { name: /^Prospective meet/ }).click();
	await expect(
		page
			.locator(
				'main:not([inert]) [data-status="prospective"], [data-slot="status-button"] [data-status="prospective"]',
			)
			.first(),
	).toBeVisible();
	await page.goBack();
	const tiles = page.locator(
		'main:not([inert]) [data-slot="grid-cells"] a[href^="/profile/"]',
	);
	await expect(tiles.nth(5)).toBeVisible();
	await page.waitForTimeout(500);
	for (const inInbox of [false, true]) {
		if (inInbox) await page.locator('nav a[href="/chat"]').click();
		await (
			inInbox
				? page.getByRole("toolbar", { name: "Conversation filters" })
				: page
		)
			.getByRole("button", { name: "Journal", exact: true })
			.click();
		const sheet = page.getByRole("dialog", { name: "Journal" });
		await sheet.getByRole("button", { name: "Prospective meet" }).click();
		if (!inInbox) await shot(page, "prospective-2-filter");
		await sheet.getByRole("button", { name: "Apply" }).click();
		if (!inInbox) {
			await expect(tiles).toHaveCount(1);
			await shot(page, "prospective-3-grid");
		}
	}
	await expect(
		page.locator('main:not([inert]) [data-slot="history-filter-end"]'),
	).toBeVisible();
});

test("assigns a profile to someone who is in the journal", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await page.getByRole("menuitem", { name: /^Met/ }).click();
	await expect(card(page).first()).toBeVisible();
	await page.goBack();
	await page.getByRole("link", { name: "Me", exact: true }).click();
	const link = page.locator('a[href="/settings/history"]');
	await link.waitFor();
	await page.waitForTimeout(500);
	await link.click();
	await expectTitle(page, "People I Met");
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
	await expect(card(page).first()).toContainText("Meets Journal");
	await shot(page, "link-3-card");
});

test("links someone by the ID of a profile", async ({ page }) => {
	await turnOn(page);
	await openFirstProfile(page);
	const id = /profile\/(\d+)/.exec(page.url())?.[1] ?? "";
	await page.goBack();
	await page.getByRole("link", { name: "Me", exact: true }).click();
	const link = page.locator('a[href="/settings/history"]');
	await link.waitFor();
	await page.waitForTimeout(500);
	await link.click();
	await expectTitle(page, "People I Met");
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
	const details = page.locator("main:not([inert])");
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
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/history"]').click();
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

test("shows the status in place of the star in Interest and on the profile", async ({
	page,
}) => {
	await turnOn(page);
	const here = page.locator("main:not([inert])");
	const mark = (id: string) =>
		here.locator(
			`a[href="/profile/${id}"] [data-slot="private-status"]:visible`,
		);
	const first = async () => {
		const people = here.locator('a[href^="/profile/"]:visible');
		await expect(people.first()).toBeVisible();
		await page.waitForTimeout(700);
		return people.first();
	};
	await page
		.getByRole("link", { name: /^Interest/ })
		.first()
		.click();
	for (const [tab, choice, status] of [
		["Taps", /^Friend/, "friend"],
		["Views", /^I’m not interested/, "notForMe"],
	] as const) {
		await page
			.getByRole("tab", { name: tab })
			.or(page.getByRole("link", { name: tab, exact: true }))
			.first()
			.click();
		const person = await first();
		const id = (await person.getAttribute("href"))!.split("/")[2]!;
		await person.click();
		await statusButton(page).waitFor();
		await page.waitForTimeout(600);
		await holdStatus(page);
		await page.getByRole("menuitem", { name: choice }).click();
		const skip = page.getByRole("button", { name: "Skip" });
		if (status === "notForMe") await skip.click();
		await expect(
			statusButton(page).locator('[data-slot="private-status"]'),
		).toHaveAttribute("data-status", status);
		await shot(page, `star-1-${status}`);
		await page.goBack();
		await expect(mark(id).first()).toHaveAttribute("data-status", status);
		await shot(page, `star-2-${status}`);
	}
});

test("is there again after every start, until it is turned off", async ({
	page,
}) => {
	await turnOn(page);
	await openFirstProfile(page);
	await holdStatus(page);
	await page.getByRole("menuitem", { name: /^Met/ }).click();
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
	await page.evaluate(() => sessionStorage.removeItem("no-face"));
	await openAppSettings(page);
	await holdTitle(page);
	await expectTitle(page, "Private App Settings");
	await shot(page, "always-1-settings");
	await page.getByRole("switch").first().click();
	await expectTitle(page, "App Settings");
	await restart();
	await page.waitForTimeout(1500);
	await expect(badge).toHaveCount(0);
	expect(
		await page.evaluate(() => localStorage.getItem("shown-at-start")),
	).toBeNull();
	// Held again, it is back, and stays after the next start.
	await openAppSettings(page);
	await holdTitle(page);
	await expectTitle(page, "Private App Settings");
	await restart();
	await expect(badge.first()).toBeVisible();

	await openAppSettings(page);
	await holdTitle(page);
	await expectTitle(page, "Private App Settings");
	const enhanced = page.getByRole("switch", { name: /^Enhanced security/ });
	await enhanced.click();
	await enhanced.scrollIntoViewIfNeeded();
	await expect(page.getByText(/^Turns off when the app is/)).toBeVisible();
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
	await page.getByRole("menuitem", { name: /^Met/ }).click();
	await expect(card(page).first()).toBeVisible();
	await page.goBack();
	await page.getByRole("link", { name: "Me", exact: true }).click();
	await page.locator('a[href="/settings/history"]').click();
	await expectTitle(page, "People I Met");
	const here = page.locator("main:not([inert])");
	await page
		.getByRole("button", { name: "Add someone not on Grindr" })
		.click();
	await page.getByRole("textbox", { name: "Name" }).fill("Dan");
	await page.getByRole("button", { name: "Save" }).click();
	await expectTitle(page, "Details");
	const none = here.locator('[data-slot="no-linked-profile"]');
	await expect(none).toContainText("No profile linked");
	await expect(
		none.getByRole("button", { name: "Link a profile" }),
	).toBeVisible();
	await shot(page, "linked-1-none");
	await page.goBack();
	await expectTitle(page, "People I Met");
	const people = here.locator('[data-slot="private-people"] li');
	await expect(people).toHaveCount(2);
	const linked = people.filter({ hasText: /On Grindr as / });
	await expect(linked).toHaveCount(1);
	await expect(linked.locator('[data-slot="link-mark"]')).toBeVisible();
	const dan = people.filter({ hasText: "Dan" });
	await expect(dan).toContainText("No profile linked");
	await expect(dan.locator('[data-slot="link-mark"]')).toHaveCount(0);
	await shot(page, "linked-2-list");
	await page.getByRole("button", { name: "On Grindr", exact: true }).click();
	await expect(people).toHaveCount(1);
	await expect(dan).toHaveCount(0);
	await linked.getByRole("link").click();
	await expectTitle(page, "Details");
	const profile = here.locator('[data-slot="linked-profile"]');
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
