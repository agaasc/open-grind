import { formatList } from "#lib/i18n/format.ts";
import { t } from "#lib/i18n/index.ts";
import {
	ageRangeLabel,
	FilterPosition,
} from "#lib/model/browse/grid/filters.ts";
import { sexualPositions } from "#lib/model/users/profiles.ts";
import type { MoodGrid } from "#lib/moods/model.ts";

export function describeMoodGrid({
	positionEnabled,
	positions,
	ageEnabled,
	age,
}: MoodGrid): string {
	const parts = positionEnabled
		? positions.map((position) =>
				position === FilterPosition.NotSpecified
					? t("common.filters.notSpecified")
					: sexualPositions[position],
			)
		: [];
	if (ageEnabled) parts.push(ageRangeLabel(age));
	return parts.length === 0
		? t("added.moods.grid.everyone")
		: formatList(parts);
}
