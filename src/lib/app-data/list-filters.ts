import z from "zod";

import { textsChoices } from "#lib/chat/texts-filter.ts";
import { filterPositionSchema } from "#lib/model/browse/grid/filters.ts";
import { journalMarks } from "#lib/private-history/history-filter.ts";

const marksSchema = z.object({
	marks: z.array(z.enum(journalMarks)).default([]).catch([]),
});
const textsSchema = z.enum(textsChoices).nullable().default(null).catch(null);
const citySchema = z.string().nullable().default(null).catch(null);

/** What Browse and the chats leave out, until it is taken away again. */
export const listFiltersSchema = z.object({
	gridTexts: textsSchema,
	inboxTexts: textsSchema,
	gridCity: citySchema,
	inboxCity: citySchema,
	gridMarks: marksSchema.default({ marks: [] }).catch({ marks: [] }),
	inboxMarks: marksSchema.default({ marks: [] }).catch({ marks: [] }),
	/** Those of the chats that Grindr knows itself. */
	inbox: z
		.object({
			favorites: z.boolean(),
			unread: z.boolean(),
			online: z.boolean(),
			rightNow: z.boolean(),
			distanceMetres: z.number().positive().nullable(),
			positions: filterPositionSchema,
		})
		.nullable()
		.default(null)
		.catch(null),
});
export type ListFilters = z.infer<typeof listFiltersSchema>;
