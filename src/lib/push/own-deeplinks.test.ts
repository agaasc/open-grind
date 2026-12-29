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
