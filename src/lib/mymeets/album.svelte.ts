import { privateMediaUrl } from "#lib/private-history/media.ts";
import type { Person, PersonMedia } from "#lib/private-history/model.ts";
import { call } from "#lib/private-history/store.ts";
import type { PickedMedia } from "#lib/platform/media-picker.ts";
import { privateHistory } from "#lib/private-history/private-history.svelte.ts";
import { type VaultItem } from "#lib/vault/model.ts";
import { vaultMediaUrl } from "#lib/vault/store.ts";
import { vault } from "#lib/vault/vault.svelte.ts";
import { setShownWith, together } from "./together.svelte";

/** A photo or video, of the journal or of the vault. */
export type Picture = {
	id: string;
	type: "photo" | "video";
	width: number | null;
	height: number | null;
	addedAt: number;
	/** Whose album it lies in, null for one of the vault. */
	owner: string | null;
	inVault: boolean;
	/** The people and meets it shows with. */
	with: string[];
};

export const pictureUrl = (
	{ id, inVault }: Pick<Picture, "id" | "inVault">,
	small = false,
): string =>
	inVault ? vaultMediaUrl({ id, small }) : privateMediaUrl({ id, small });

function ofPerson(person: Person, media: PersonMedia): Picture {
	const shown = together().shown[media.id];
	const isHis = !shown?.without.includes(person.id);
	return {
		...{ id: media.id, type: media.type, addedAt: media.addedAt },
		...{ width: media.width, height: media.height },
		...{ owner: person.id, inVault: false },
		with: [
			...new Set([...(isHis ? [person.id] : []), ...(shown?.with ?? [])]),
		],
	};
}

const byProfile = $derived(
	new Map(
		privateHistory.people.flatMap(({ id, profileId }) =>
			profileId === null ? [] : [[profileId, id] as const],
		),
	),
);

/** Saved from his profile or chat, it is one of him without another word. */
function ofVault(item: VaultItem): Picture {
	const shown = together().shown[item.id];
	const { source, profileId } = item.group;
	const his =
		source === "received" && profileId !== null
			? (byProfile.get(profileId) ?? null)
			: null;
	const isHis = his !== null && !shown?.without.includes(his);
	return {
		...{ id: item.id, type: item.type, addedAt: item.savedAt },
		...{ width: item.width, height: item.height },
		...{ owner: his, inVault: true },
		with: [...new Set([...(isHis ? [his] : []), ...(shown?.with ?? [])])],
	};
}

const pictures = $derived(
	[
		...privateHistory.people.flatMap((person) =>
			person.media.map((media) => ofPerson(person, media)),
		),
		...vault.items.map(ofVault),
	].sort((a, b) => b.addedAt - a.addedAt),
);

/** Everything there is, of the vault only while that is open. */
export const allPictures = (): readonly Picture[] => pictures;

/** What shows with this person or meet, the first one first. */
export const picturesWith = (id: string): Picture[] =>
	pictures
		.filter((picture) => picture.with.includes(id))
		.sort((a, b) => a.addedAt - b.addedAt);

/** How many more would show here if the vault was open. */
export const hiddenWith = (id: string): number =>
	vault.open
		? 0
		: Object.entries(together().shown).filter(
				([media, shown]) =>
					shown.with.includes(id) && pictureById(media) === null,
			).length;

export const pictureById = (id: string): Picture | null =>
	pictures.find((picture) => picture.id === id) ?? null;

/** A copy for the Photos app. False when the person closed the sheet. */
export const savePicture = ({ id, inVault }: Picture): Promise<boolean> =>
	inVault
		? vault.letOut([id], "photos")
		: call<boolean>("photo_vault_save_private", { id });

/** Into the vault, with nobody or right away with someone. */
export async function addToVault({
	media,
	showWith,
}: {
	media: PickedMedia;
	showWith: string | null;
}): Promise<void> {
	const { id } = await vault.addFile(media);
	if (showWith !== null)
		await setShownWith({
			...{ media: id, id: showWith, on: true, owner: null },
		});
}

/** Who keeps a photo once the one it lies with is deleted. */
export const heirOf = (media: string): string | null =>
	together().shown[media]?.with.find(
		(id) => privateHistory.personById(id) !== null,
	) ?? null;

/** Everywhere, and from the device. */
export async function deletePicture(picture: Picture): Promise<void> {
	if (picture.inVault) await vault.remove([picture.id]);
	else if (picture.owner !== null)
		await privateHistory.removeMedia({
			personId: picture.owner,
			mediaId: picture.id,
		});
}
