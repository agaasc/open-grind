import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
	invoke: vi.fn(),
	releaseAccount: vi.fn(),
	getProfile: vi.fn(),
	signedInProfileId: vi.fn(),
	noteFastMode: vi.fn(),
	confirm: false,
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: calls.invoke }));
vi.mock("./fast-mode-after-switch", () => ({
	noteFastMode: calls.noteFastMode,
}));
vi.mock("#lib/api/sign-out.ts", () => ({
	releaseAccount: calls.releaseAccount,
}));
vi.mock("#lib/api/current-session.ts", () => ({
	signedInProfileId: calls.signedInProfileId,
}));
vi.mock("#lib/api/users/profiles.ts", () => ({
	getProfile: calls.getProfile,
}));
vi.mock("#lib/app-data/preferences.svelte.ts", () => ({
	preferencesSnapshot: () => ({ confirmAccountSwitch: calls.confirm }),
}));
vi.mock("#lib/chat/inbox-last-viewed.svelte.ts", () => ({
	inboxLastViewed: { clearStored: vi.fn() },
}));
vi.mock("#lib/interest/taps-last-viewed.ts", () => ({
	tapsLastViewed: { clearStored: vi.fn() },
}));

import { addAccount, otherAccounts, switchAccount } from "./accounts";

const replace = vi.fn();
const label = { name: "Alex", photo: "hash" };
const commands = () => calls.invoke.mock.calls.map(([command]) => command);

beforeEach(() => {
	vi.resetAllMocks();
	calls.confirm = false;
	vi.stubGlobal("location", { replace });
	vi.spyOn(console, "error").mockImplementation(() => {});
	calls.getProfile.mockResolvedValue({
		displayName: "Alex",
		medias: [{ mediaHash: "hash" }],
	});
});

describe("several accounts", () => {
	it("lists the one used last first", async () => {
		const account = { name: null, photo: null };
		calls.invoke.mockResolvedValue([
			{ ...account, profileId: 1, lastUsed: 10 },
			{ ...account, profileId: 2, lastUsed: 20 },
		]);
		const ids = (await otherAccounts()).map(({ profileId }) => profileId);
		expect(ids).toEqual([2, 1]);
	});

	it("releases the account in use, switches, and starts over", async () => {
		await switchAccount({ to: 2, current: 1 });
		expect(calls.noteFastMode).toHaveBeenCalledBefore(calls.releaseAccount);
		expect(calls.releaseAccount).toHaveBeenCalledOnce();
		expect(calls.invoke).toHaveBeenCalledWith("switch_account", {
			profileId: 2,
			label,
		});
		expect(replace).toHaveBeenCalledWith("/");
	});

	it("changes nothing when Face ID says no", async () => {
		calls.confirm = true;
		calls.invoke.mockRejectedValue("cancelled");
		await expect(switchAccount({ to: 2, current: 1 })).rejects.toBe(
			"cancelled",
		);
		expect(commands()).toEqual(["account_switch_confirm"]);
		expect(calls.releaseAccount).not.toHaveBeenCalled();
		expect(replace).not.toHaveBeenCalled();
	});

	it("starts over when it stopped halfway", async () => {
		calls.invoke.mockRejectedValue(new Error("no"));
		calls.signedInProfileId.mockResolvedValue(1);
		await expect(switchAccount({ to: 2, current: 1 })).rejects.toThrow();
		expect(replace).not.toHaveBeenCalled();
		calls.signedInProfileId.mockResolvedValue(null);
		await expect(switchAccount({ to: 2, current: 1 })).rejects.toThrow();
		expect(replace).toHaveBeenCalledOnce();
	});

	it("keeps the account in use before another one signs in", async () => {
		calls.getProfile.mockRejectedValue(new Error("offline"));
		await addAccount(1);
		expect(calls.invoke).toHaveBeenCalledWith("set_account_aside", {
			label: { name: null, photo: null },
		});
		expect(replace).toHaveBeenCalledWith("/");
	});
});
