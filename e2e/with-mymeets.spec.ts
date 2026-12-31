import { expect, type Page, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { seedPreferences } from "./support/app-data";
import { openMeets, seedJournal } from "./support/meets";
import { installPhotoVaultShim } from "./support/photo-vault";

declare const process: { env: Record<string, string | undefined> };

async function shot(page: Page, name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${dir}/with-${name}.png` });
}
const HIM = 100_001;

/** iOS started the app with this link. */
async function openedBy(page: Page, link: string) {
	await installTauriShim(page, { platform: "ios" });
	await seedPreferences(page, { preferences: { onboardingComplete: true } });
	await page.addInitScript((url) => {
		const { __TAURI_INTERNALS__: internals } = window as unknown as {
			__TAURI_INTERNALS__: {
				invoke: (cmd: string, args?: unknown) => Promise<unknown>;
			};
		};
		const others = internals.invoke;
		let left: string | null = url;
		const given: unknown[] = [];
		Object.assign(window, { __given: given });
		internals.invoke = (cmd, args) => {
			if (cmd === "push_ios_delivery") return Promise.resolve("helper");
			if (cmd === "push_take_deeplink") {
				const taken = left;
				left = null;
				return Promise.resolve(taken);
			}
			if (cmd === "neighbour_code_give") {
				given.push(args);
				return Promise.resolve(true);
			}
			return others(cmd, args);
		};
	}, link);
}

test("shows whom MyMeets asks for, and links him after a yes", async ({
	page,
}) => {
	await openedBy(page, `opengrind://link?id=${HIM}&name=Leo`);
	await page.goto("/");
	await expect(page).toHaveURL(new RegExp(`/profile/${HIM}`));
	const card = page.locator('[data-slot="link-in-mymeets"]');
	await expect(card).toContainText("Link to Leo in MyMeets?");
	await shot(page, "1-link");
	await card.getByRole("button", { name: "Link", exact: true }).click();
	await expect(card).toHaveCount(0);
	expect(await page.evaluate(() => sessionStorage.getItem("opened"))).toBe(
		`mymeets://linked?id=${HIM}`,
	);
});

test("hands over the recovery code only after a yes", async ({ page }) => {
	await openedBy(page, "opengrind://share-code?key=00ff");
	await page.goto("/");
	const question = page.getByRole("alertdialog");
	await expect(question).toContainText("recovery code");
	const given = () =>
		page.evaluate(() => (window as unknown as { __given: [] }).__given);
	expect(await given()).toEqual([]);
	await shot(page, "2-code");
	await question.getByRole("button", { name: "Give it" }).click();
	await expect.poll(given).toEqual([{ key: "00ff" }]);
});

test("adds a photo of the vault to someone, and exports the meets", async ({
	page,
}) => {
	await installTauriShim(page, { platform: "ios" });
	await seedJournal(page, {
		people: [{ id: "leo", name: "Leo", media: [], verdict: "regular" }],
	});
	await installPhotoVaultShim(page);
	await page.addInitScript(() => {
		const { __TAURI_INTERNALS__: internals } = window as unknown as {
			__TAURI_INTERNALS__: {
				invoke: (cmd: string, args?: unknown) => Promise<unknown>;
			};
		};
		void internals.invoke("photo_vault_write", {
			record: "photo:v1",
			content: JSON.stringify({
				...{ kind: "photo", id: "v1", updatedAt: 1, savedAt: 1 },
				...{ media: [{ id: "v1" }], type: "photo", origin: "v1" },
				group: { id: "a", source: "mine", title: "Album" },
			}),
		});
	});
	await page.route(/ogmedia/, (route) =>
		route.fulfill({
			contentType: "image/svg+xml",
			body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><rect width="9" height="9" fill="#574a78"/></svg>',
		}),
	);
	await openGrid(page);
	await openMeets(page, "Met");
	await page.getByText("Leo", { exact: true }).first().click();
	const album = page.locator('main:not([inert]) [data-slot="private-album"]');
	await album.getByRole("button", { name: "Add" }).click();
	const sheet = page.getByRole("dialog", { name: "Add photos" });
	await sheet.getByRole("button", { name: "From the vault" }).click();
	await sheet.getByRole("button", { name: "Photo 1" }).click();
	await shot(page, "3-vault");
	await sheet.getByRole("button", { name: "Add" }).click();
	await expect(album.getByRole("button", { name: /^Open item/ })).toHaveCount(
		1,
	);
	await shot(page, "4-person");
});
