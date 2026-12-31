import { expect, test } from "@playwright/test";

import { installTauriShim, openGrid } from "./support/app";
import { installPersistentAppData } from "./support/app-data";
import { installChatCacheShim } from "./support/chat-cache";

test("the filters are still there when the app is opened again", async ({
	page,
}) => {
	await installTauriShim(page, { platform: "ios" });
	await installPersistentAppData(page);
	await installChatCacheShim(page);
	await openGrid(page);
	const chats = page.getByRole("button", { name: "Chats", exact: true });
	const replies = page.getByRole("button", { name: "Replies", exact: true });
	const unread = page.getByRole("button", { name: "Unread", exact: true });
	const sheet = page.getByRole("dialog", { name: "Chats" });
	const choice = (name: string) => sheet.getByRole("button", { name });
	const inbox = () => page.locator('nav a[href="/chat"]').click();

	await chats.click();
	await choice("Have not texted before").click();
	await choice("Apply").click();
	await inbox();
	await replies.click();
	await choice("I texted, no reply").click();
	await choice("Apply").click();
	await unread.click();
	await expect(unread).toHaveAttribute("aria-pressed", "true");
	await page.waitForTimeout(500);

	await page.goto("/");
	await chats.click();
	await expect(choice("Have not texted before")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await choice("Reset").click();
	await choice("Apply").click();
	await inbox();
	await expect(unread).toHaveAttribute("aria-pressed", "true");
	await replies.click();
	await expect(choice("I texted, no reply")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await page.waitForTimeout(500);

	await page.goto("/");
	await chats.click();
	await expect(choice("Have not texted before")).toHaveAttribute(
		"aria-pressed",
		"false",
	);
});
