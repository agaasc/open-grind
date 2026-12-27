import { expect, type Page, test } from "@playwright/test";

import {
	DEMO_CONVERSATION,
	DEMO_CONVERSATION_ID,
	emitMessageSent,
	installEventInjection,
	installTauriShim,
	MESSAGE_ROW,
} from "./support/app";

const COUNT = 150;
const SCROLLER = '[data-slot="messages-scroller"]';

async function fill(page: Page): Promise<void> {
	await installTauriShim(page, { platform: "ios" });
	await installEventInjection(page);
	await page.goto(DEMO_CONVERSATION);
	await page.locator(MESSAGE_ROW).first().waitFor();
	const from = Date.now() + 60_000;
	for (let index = 0; index < COUNT; index++)
		await emitMessageSent(page, {
			type: "Text",
			body: { text: `Line ${index} ${"word ".repeat(index % 40)}` },
			messageId: `long-${index}`,
			conversationId: DEMO_CONVERSATION_ID,
			senderId: index % 3 === 0 ? 123456000 : 100001,
			timestamp: from + index * 1000,
			unsent: false,
			reactions: [],
			replyToMessage: null,
		});
	await expect(
		page.locator(MESSAGE_ROW).filter({ hasText: `Line ${COUNT - 1} ` }),
	).toBeVisible();
}

const far = (page: Page) => page.locator("[data-far-row]");
const heights = (page: Page) =>
	page.locator(SCROLLER).evaluate((scroller) => ({
		scroll: scroller.scrollHeight,
		rows: [...scroller.querySelectorAll('[data-slot="message"]')].map(
			(row) => Math.round(row.getBoundingClientRect().height),
		),
	}));

test("messages far away keep their height and come back", async ({ page }) => {
	await fill(page);
	await expect.poll(() => far(page).count()).toBeGreaterThan(80);
	const skipped = await heights(page);
	await page.evaluate(() => {
		const style = document.createElement("style");
		style.id = "all";
		style.textContent =
			"[data-far-row]{content-visibility:visible!important}";
		document.head.append(style);
	});
	expect(await heights(page)).toEqual(skipped);
	await page.evaluate(() => document.querySelector("#all")?.remove());

	// Reading upwards, what is on the screen stays where it is.
	const box = page.locator(SCROLLER);
	for (let step = 0; step < 12; step++) {
		const before = await box.evaluate((scroller) => {
			scroller.scrollTop -= 700;
			return scroller.scrollHeight;
		});
		await page.waitForTimeout(80);
		expect(await box.evaluate(({ scrollHeight }) => scrollHeight)).toBe(
			before,
		);
	}
	await box.evaluate((scroller) => (scroller.scrollTop = 0));
	const first = page.locator(MESSAGE_ROW).filter({ hasText: /Line 0/ });
	await first.scrollIntoViewIfNeeded();
	await expect(first).toBeInViewport();
});

test("another width measures them anew", async ({ page }) => {
	await fill(page);
	await expect.poll(() => far(page).count()).toBeGreaterThan(80);
	await page.setViewportSize({ width: 480, height: 844 });
	await page.waitForTimeout(300);
	await expect.poll(() => far(page).count()).toBeGreaterThan(80);
	const skipped = await heights(page);
	await page.addStyleTag({
		content: "[data-far-row]{content-visibility:visible!important}",
	});
	expect(await heights(page)).toEqual(skipped);
});
