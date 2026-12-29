import { t } from "#lib/i18n/index.ts";
import { healthItems } from "./health.svelte";
import { type TestSite, testNames, vaccineNames } from "./model";

const isOf = <Name extends string>(
	names: readonly Name[],
	name: string,
): name is Name => (names as readonly string[]).includes(name);

export function testName(test: string): string {
	if (isOf(testNames, test)) return t(`added.health.test.name.${test}`);
	return healthItems("ownTest").find(({ id }) => id === test)?.name ?? "?";
}

export const testNameAt = (test: string, site: TestSite | null): string =>
	site === null
		? testName(test)
		: t("added.health.test.at", {
				name: testName(test),
				site: t(`added.health.test.site.${site}`).toLowerCase(),
			});

export function vaccineName(vaccine: string): string {
	if (isOf(vaccineNames, vaccine))
		return t(`added.health.vaccine.name.${vaccine}`);
	return (
		healthItems("ownVaccine").find(({ id }) => id === vaccine)?.name ?? "?"
	);
}
