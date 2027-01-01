import { isMyMeets } from "#lib/mymeets/here.ts";
import {
	type ExtraId,
	type ExtrasChoice,
	isOn,
	readChoice,
	withExtra,
} from "./model";

const MEMORY = "extra-features";

function stored(): string | null {
	try {
		return localStorage.getItem(MEMORY);
	} catch {
		return null;
	}
}

let choice = $state.raw<ExtrasChoice>(readChoice(stored()));

export const extrasChoice = (): ExtrasChoice => choice;

/** What MyMeets is made of. There is nothing to turn off in it. */
const IN_MYMEETS: ReadonlySet<ExtraId> = new Set([
	...([
		"meets",
		"health",
		"bottoming",
		"vault",
		"details",
		"phones",
	] as const),
	...(["socials", "city", "savedProfiles", "backup", "sync"] as const),
]);

/** Whether this feature of ours is there. Of this device alone. */
export const extra = (id: ExtraId): boolean =>
	isMyMeets ? IN_MYMEETS.has(id) : isOn(id, choice);

export const anyExtra = (...ids: ExtraId[]): boolean => ids.some(extra);

/** Nothing of ours may show or run, the way back in the settings aside. */
export const isOriginal = (): boolean => choice.original;

function keep(next: ExtrasChoice): void {
	localStorage.setItem(MEMORY, JSON.stringify(next));
	choice = next;
}

export const setExtra = (id: ExtraId, on: boolean): void =>
	keep(withExtra(choice, { id, on }));

/** What was on before is on again after it. */
export const setOriginal = (original: boolean): void =>
	keep({ ...choice, original });
