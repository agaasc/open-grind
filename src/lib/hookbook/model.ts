import z from "zod";

import { protectionSchema } from "#lib/private-history/model.ts";

/** What the app Hookbook exported, as read outside the page. */
export const hookbookSchema = z.object({
	partners: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			phone: z.string(),
			address: z.string(),
			note: z.string(),
			archived: z.boolean(),
			addedAt: z.number().nullable(),
			assets: z.array(z.string()),
		}),
	),
	activities: z.array(
		z.object({
			id: z.string(),
			at: z.number(),
			partners: z.array(z.string()),
			unknownPartners: z.number(),
			protection: protectionSchema.nullable(),
			stars: z.number(),
			tags: z.array(z.string()),
			place: z.string(),
			address: z.string(),
			note: z.string(),
		}),
	),
	tagGroups: z.array(
		z.object({ name: z.string(), tags: z.array(z.string()) }),
	),
	missingMedia: z.number(),
});
export type Hookbook = z.infer<typeof hookbookSchema>;
