import z from "zod";

import { mediaUrlSchema } from "#lib/model/media.ts";
import {
	arrayOfParsableEntries,
	knownValueOrNull,
} from "#lib/model/tolerance.ts";
import { unixTimestampMsSchema, unmodeledSchema } from "#lib/model/types.ts";

export const albumPreviewSchema = z.object({
	albumId: z.int(),
	hasUnseenContent: z.boolean(),
});

export const albumMinSchema = albumPreviewSchema.extend({
	albumName: z.string().nullable(),
	profileId: z.int(),
	albumViewable: z.boolean(),
});

export const albumDetailsSchema = z.object({
	sharedCount: z.int(),
	createdAt: z.iso.datetime({ local: true }),
	updatedAt: z.iso.datetime({ local: true }),
});

export const AlbumExpiration = {
	INDEFINITE: 0,
	ONCE: 1,
	TEN_MINUTES: 2,
	ONE_HOUR: 3,
	ONE_DAY: 4,
} as const;

export const albumExpirationTypeSchema = z.enum(
	Object.keys(AlbumExpiration) as (keyof typeof AlbumExpiration)[],
);

/** Grindr says it by name or by number. */
const receivedExpirationTypeSchema = z.union([
	albumExpirationTypeSchema,
	z
		.enum(AlbumExpiration)
		.transform(
			(number) => albumExpirationTypeSchema.options[number] ?? "ONCE",
		),
]);

export type AlbumExpirationType = z.infer<typeof albumExpirationTypeSchema>;

export const albumExpirationSchema = z.object({
	expiresAt: unixTimestampMsSchema.nullable(),
	expirationType: knownValueOrNull({
		value: receivedExpirationTypeSchema,
		label: "album expirationType",
	}).optional(),
});

export const albumContentMin = z.object({
	contentId: z.int(),
	contentType: z.string(),
	coverUrl: mediaUrlSchema.nullable(),
	statusId: z.int(),
});

export const albumContentSchema = albumContentMin.extend({
	thumbUrl: mediaUrlSchema,
	url: mediaUrlSchema.or(z.literal("")),
	processing: z.boolean(),
	rejectionId: unmodeledSchema,
});

export type AlbumContent = z.infer<typeof albumContentSchema>;

export const albumContentWithHashSchema = albumContentSchema.extend({
	contentHash: z.string().optional(),
});

export const myAlbumSchema = albumDetailsSchema.extend({
	albumId: z.int(),
	albumName: z.string().nullable(),
	profileId: z.int(),
	version: z.int(),
	content: z.array(albumContentWithHashSchema),
	isShareable: z.boolean(),
});

export type MyAlbum = z.infer<typeof myAlbumSchema>;

export const myAlbumsResponseSchema = z.object({
	albums: z.array(myAlbumSchema),
});

export const albumShareRequestSchema = z.object({
	profiles: z.array(
		z.object({
			profileId: z.int(),
			expirationType: albumExpirationTypeSchema,
		}),
	),
});

export type AlbumShareRequest = z.infer<typeof albumShareRequestSchema>;

export const albumSharesResponseSchema = z.object({
	profileIds: z.array(z.int()),
});

export const albumUnshareRequestProfileItemSchema = z.object({
	profileId: z.int(),
	shareId: z.string(),
});

export const albumUnshareRequestSchema = z.object({
	profiles: z.array(albumUnshareRequestProfileItemSchema),
});

export type AlbumUnshareRequest = z.infer<typeof albumUnshareRequestSchema>;

export const albumNameRequestSchema = z.object({
	albumName: z.string().max(255).nullable(),
});

export type AlbumNameRequest = z.infer<typeof albumNameRequestSchema>;

export const albumNameResponseSchema = z.object({
	albumId: z.int(),
	albumName: z.string().nullable(),
});

export const albumContentOrderRequestSchema = z.object({
	contentIds: z.array(z.int()),
});

export type AlbumContentOrderRequest = z.infer<
	typeof albumContentOrderRequestSchema
>;

/** One that someone else shared with us. */
export const sharedAlbumSchema = z.object({
	albumId: z.int(),
	hasUnseenContent: z.boolean().default(false),
	albumViewable: z.boolean(),
	...albumExpirationSchema.shape,
	/** Only one of its photos, blurred. */
	content: z
		.object({ coverUrl: mediaUrlSchema.nullable() })
		.nullish()
		.catch(null),
	contentCount: z
		.object({ imageCount: z.int(), videoCount: z.int() })
		.nullish()
		.catch(null),
});

export type SharedAlbum = z.infer<typeof sharedAlbumSchema>;

export const sharedAlbumsResponseSchema = z.object({
	albums: z.array(sharedAlbumSchema),
});

/** One of all that others share with us, as the Albums page lists it. */
const feedAlbumSchema = z.object({
	albumId: z.int(),
	ownerProfileId: z.int(),
	hasUnseenContent: z.boolean().catch(false),
	albumViewable: z.boolean().catch(true),
	expiresAt: unixTimestampMsSchema.nullish().catch(null),
	imageCount: z.int().catch(0),
	videoCount: z.int().catch(0),
	coverContent: z
		.object({ location: mediaUrlSchema.nullable() })
		.nullish()
		.catch(null),
	profile: z
		.object({
			name: z.string().nullish().catch(null),
			profileUrl: mediaUrlSchema.nullish().catch(null),
			onlineUntil: z.number().nullish().catch(null),
		})
		.nullish()
		.catch(null),
});
export type FeedAlbum = z.infer<typeof feedAlbumSchema>;

export const albumFeedResponseSchema = z.object({
	sharedAlbums: arrayOfParsableEntries({
		entries: feedAlbumSchema,
		label: "shared albums",
	}),
});

export type AlbumFeedFilters = {
	isFavorite: boolean;
	isOnline: boolean;
	onlyVideo: boolean;
};

export const albumStorageLimitsSchema = z.object({
	subscriptionType: z.string(),
	maxAlbums: z.int(),
	maxContentItemsPerAlbum: z.int(),
	maxShares: z.int(),
	maxViewableAlbums: z.int(),
	maxViewableVideos: z.int(),
	maxContentSize: z.int(),
	maxContentSizeHumanReadable: z.string(),
	maxVideoLength: z.int(),
	minVideoLength: z.int(),
	maxShareableAlbums: z.int(),
	maxVideosPerAlbum: z.int(),
});

export type AlbumStorageLimits = z.infer<typeof albumStorageLimitsSchema>;

export const albumContentUploadResponseSchema = z.object({
	contentId: z.int(),
	contentUrl: z.string().nullable(),
});

export const albumContentProcessingResponseSchema = z.object({
	processing: z.boolean(),
});
