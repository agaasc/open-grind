import { extra } from "#lib/extras/extras.svelte.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { type HealthMark, marksOf } from "./contacts";
import {
	healthItems,
	ownHealthSettings,
	saveHealth,
	testDays,
} from "./health.svelte";
import type { Told, WithId } from "./model";

const none = new Map<string, never>();

/** Shown and hidden together with the marks of the meets. */
class HealthMarks {
	readonly #shown = $derived(
		extra("health") && privateHistory.open && ownHealthSettings().marks,
	);
	readonly #marks: Map<string, HealthMark> = $derived(
		this.#shown
			? marksOf({
					tests: testDays(),
					meetings: privateHistory.meetings,
					now: Date.now(),
				})
			: none,
	);
	readonly #told: Map<string, WithId<Told>> = $derived(
		this.#shown
			? new Map(
					healthItems("told")
						.filter(({ done }) => !done)
						.map((told) => [told.person, told]),
				)
			: none,
	);

	#idOf(profileId: number | null | undefined): string | null {
		return profileId === null || profileId === undefined
			? null
			: (privateHistory.person(profileId)?.id ?? null);
	}
	of(profileId: number | null | undefined): HealthMark | null {
		const id = this.#shown ? this.#idOf(profileId) : null;
		return id === null ? null : (this.#marks.get(id) ?? null);
	}
	toldBy(profileId: number | null | undefined): WithId<Told> | null {
		const id = this.#shown ? this.#idOf(profileId) : null;
		return id === null ? null : (this.#told.get(id) ?? null);
	}
}
export const healthMarks = new HealthMarks();

export async function markInformed({
	test: id,
	contact,
}: HealthMark): Promise<void> {
	const test = testDays().find((one) => one.id === id);
	if (test === undefined || test.informed.includes(contact.id)) return;
	const { id: _, ...item } = test;
	await saveHealth({ ...item, informed: [...item.informed, contact.id] }, id);
}
