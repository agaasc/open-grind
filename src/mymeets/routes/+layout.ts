import { getPreferences } from "#lib/app-data/preferences.svelte.ts";

export const ssr = false;
export const csr = true;

export async function load(): Promise<void> {
	await getPreferences().catch((error: unknown) => console.error(error));
}
