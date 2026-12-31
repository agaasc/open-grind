import type { FeedAlbum } from "#lib/model/messaging/albums.ts";

/** One entry for each person, in the order of his first album. */
export const byPerson = (albums: readonly FeedAlbum[]): FeedAlbum[][] => [
	...Map.groupBy(albums, ({ ownerProfileId }) => ownerProfileId).values(),
];
