import { expect, test } from "vitest";

import type { FeedAlbum } from "#lib/model/messaging/albums.ts";
import { byPerson } from "./by-person";

const album = (albumId: number, ownerProfileId: number) =>
	({ albumId, ownerProfileId }) as FeedAlbum;

test("puts all albums of one person together, in the order they came", () => {
	const people = byPerson([album(1, 7), album(2, 8), album(3, 7)]);
	expect(
		people.map((albums) => albums.map(({ albumId }) => albumId)),
	).toEqual([[1, 3], [2]]);
});
