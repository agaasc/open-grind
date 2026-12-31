import { expect, it, vi } from "vitest";

import {
	followOwnDeeplink,
	opensOwnDeeplink,
	PLANS_DEEPLINK,
} from "./own-deeplinks";

it("opens at once, or when the page is there", () => {
	expect(followOwnDeeplink("grindr://taps-inbox")).toBe(false);
	expect(followOwnDeeplink(PLANS_DEEPLINK)).toBe(true);
	const open = vi.fn();
	const stop = opensOwnDeeplink(PLANS_DEEPLINK, open);
	expect(open).toHaveBeenCalledOnce();
	followOwnDeeplink(PLANS_DEEPLINK);
	expect(open).toHaveBeenCalledTimes(2);
	stop();
	followOwnDeeplink(PLANS_DEEPLINK);
	expect(open).toHaveBeenCalledTimes(2);
});

it("opens what the link says, also before the page was there", () => {
	expect(followOwnDeeplink("https://example.org")).toBe(false);
	expect(followOwnDeeplink("opengrind://profile?id=100001")).toBe(true);
	const profile = vi.fn();
	const stop = opensOwnDeeplink("opengrind://profile", (values) =>
		profile(values.get("id")),
	);
	expect(profile).toHaveBeenCalledExactlyOnceWith("100001");
	followOwnDeeplink("opengrind://profile?id=100002");
	expect(profile).toHaveBeenLastCalledWith("100002");
	stop();
	followOwnDeeplink("opengrind://profile?id=100003");
	expect(profile).toHaveBeenCalledTimes(2);
});

it("tells a link with a value from the one without", () => {
	const [health, answered] = [vi.fn(), vi.fn()];
	opensOwnDeeplink("opengrind://health", health);
	opensOwnDeeplink("opengrind://health?answer", answered);
	followOwnDeeplink("opengrind://health?answer");
	expect(health).not.toHaveBeenCalled();
	followOwnDeeplink("opengrind://health");
	expect(answered).toHaveBeenCalledTimes(1);
	expect(health).toHaveBeenCalledTimes(1);
});
