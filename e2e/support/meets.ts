import { expect, type Page } from "@playwright/test";

import { installPrivateHistoryShim } from "./private-history";

type Fields = Record<string, unknown>;

/** A journal that is there before the app starts. Call it before that,
 * and in place of the shim of the journal. */
export async function seedJournal(
	page: Page,
	{
		people = [],
		meetings = [],
		plans = [],
		settings = {},
		raw = [],
	}: {
		people?: Fields[];
		meetings?: Fields[];
		plans?: Fields[];
		settings?: Fields;
		/** Written as they are, such as those of an earlier version. */
		raw?: Fields[];
	},
): Promise<void> {
	const always = { v: 2, createdAt: 1, updatedAt: 1 };
	const records = [
		...people.map((one) => ({
			...{ ...always, kind: "person", profileId: null },
			...one,
		})),
		...meetings.map((one) => ({ ...always, kind: "meeting", ...one })),
		...plans.map((one) => ({ ...always, kind: "plan", ...one })),
		{ ...always, kind: "settings", ...settings },
		...raw,
	].map((record) => [
		record.kind === "settings"
			? "settings"
			: `${String(record.kind)}:${String((record as Fields)["id"])}`,
		JSON.stringify(record),
	]);
	await page.addInitScript((kept) => {
		if (sessionStorage.getItem("journal") !== null) return;
		sessionStorage.setItem("journal", kept);
		// The marks show, as they do after the first time.
		sessionStorage.setItem("staying", "1");
		localStorage.setItem("shown-at-start", "1");
	}, JSON.stringify(records));
	// It reads them as it starts, so it has to come after them.
	await installPrivateHistoryShim(page);
}

/** The third page of the inbox, which asks for Face ID by itself. */
export async function openMeets(
	page: Page,
	part: "Next" | "Met" | "No",
): Promise<void> {
	await page.locator('nav a[href="/chat"]').click();
	await page
		.locator('main:not([inert]) [data-slot="inbox-tabs"]')
		.getByRole("button", { name: "Meets" })
		.click();
	const parts = page.getByRole("group", { name: "Parts of Meets" });
	await expect(parts).toBeVisible();
	await parts.getByRole("button", { name: part, exact: true }).click();
}
