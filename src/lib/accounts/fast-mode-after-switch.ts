import z from "zod";

import { type HelperState, helperState } from "#lib/push/helper.ts";
import { currentPlatform } from "#lib/platform/os.ts";

const MEMORY = "fast-mode-accounts";

const memorySchema = z.object({
	/** Accounts that had Fast Mode on when they were left. */
	wanted: z.array(z.number()).default([]),
	/** Set by a switch, until the question was answered. */
	ask: z.boolean().default(false),
});
type Memory = z.infer<typeof memorySchema>;

function remembered(): Memory {
	try {
		return memorySchema.parse(
			JSON.parse(localStorage.getItem(MEMORY) ?? "{}"),
		);
	} catch {
		return memorySchema.parse({});
	}
}

function remember(memory: Memory): void {
	try {
		localStorage.setItem(MEMORY, JSON.stringify(memory));
	} catch (error) {
		console.error(error);
	}
}

const PAIRED: readonly HelperState[] = ["paired", "stopped", "outdated"];
const CAN_PAIR: readonly HelperState[] = ["off", "pairAgain"];

/**
 * Fast Mode belongs to the account it was turned on in, and leaving that
 * account ends it. Call this before leaving, while its state is still known.
 */
export async function noteFastMode({
	leaving,
	to,
}: {
	leaving: number | null;
	/** Null for an account that is only now being added. */
	to: number | null;
}): Promise<void> {
	if (currentPlatform() !== "ios" || leaving === null) return;
	const state = await helperState().catch(() => null);
	if (state === null) return;
	const { wanted: before } = remembered();
	const paired = PAIRED.includes(state);
	const wanted = before.filter((id) => id !== leaving);
	if (paired) wanted.push(leaving);
	remember({ wanted, ask: paired || (to !== null && before.includes(to)) });
}

/** Whether to ask now that another account is in use. */
export async function asksForFastMode(): Promise<boolean> {
	if (currentPlatform() !== "ios" || !remembered().ask) return false;
	const state = await helperState().catch(() => null);
	return state !== null && CAN_PAIR.includes(state);
}

export function answeredFastMode(): void {
	remember({ ...remembered(), ask: false });
}
