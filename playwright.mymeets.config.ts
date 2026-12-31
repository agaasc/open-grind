import { defineConfig } from "@playwright/test";

import original from "./playwright.config";

const PORT = 5181;

/** MyMeets, which the same source makes with pages of its own. */
export default defineConfig(original, {
	testDir: "e2e-mymeets",
	use: { baseURL: `http://localhost:${PORT}` },
	webServer: [
		{
			command: `bunx vite build && bunx vite preview --port ${PORT} --strictPort`,
			port: PORT,
			reuseExistingServer: true,
			timeout: 600_000,
			env: {
				OPEN_GRIND_APP: "mymeets",
				OPEN_GRIND_DEMO: "1",
				PUBLIC_TEST_INSETS: "1",
				PUBLIC_BACKDROP_BLUR: "max",
			},
		},
	],
});
