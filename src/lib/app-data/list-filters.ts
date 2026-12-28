import z from "zod";

import { textsChoices } from "#lib/chat/texts-filter.ts";
import { filterPositionSchema } from "#lib/model/browse/grid/filters.ts";
import { hidable, journalMarks } from "#lib/private-history/history-filter.ts";

const marksSchema = z.object({
	marks: z.array(z.enum(journalMarks)).default([]).catch([]),
	hide: z.array(z.enum(hidable)).default([]).catch([]),
});
const NO_MARKS = marksSchema.parse({});
const textsSchema = z.enum(textsChoices).nullable().default(null).catch(null);
const citySchema = z.string().nullable().default(null).catch(null);

/** What Browse and the chats leave out, until it is taken away again. */
export const listFiltersSchema = z.object({
	gridTexts: textsSchema,
	inboxTexts: textsSchema,
	gridCity: citySchema,
	inboxCity: citySchema,
	gridMarks: marksSchema.default(NO_MARKS).catch(NO_MARKS),
	inboxMarks: marksSchema.default(NO_MARKS).catch(NO_MARKS),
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
