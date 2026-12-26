import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
	getProfile: vi.fn(),
	getProfileUploadedPhotos: vi.fn(),
	invalidateProfile: vi.fn(),
	saveProfilePhotos: vi.fn(),
	updateOwnProfile: vi.fn(),
}));

vi.mock("#lib/api/users/profiles.ts", () => api);

import { ProfileModerationError } from "#lib/api/users/profile-moderation.ts";
import { type Profile, SexualPosition } from "#lib/model/users/profiles.ts";
import { gridFor, looksOf } from "./model";
import { wear, wornWithoutTrouble } from "./wear";

const APPROVED = 1;
const media = (mediaHash: string, state = APPROVED) => ({ mediaHash, state });

const profile = {
	profileId: 7,
	displayName: "Alex",
	aboutMe: "Hello",
	sexualPosition: 3,
	showPosition: true,
	lookingFor: [2, 3],
	profileTags: ["flip"],
	medias: [media("a"), media("b")],
	age: 40,
	height: 180,
	weight: 80_000,
	genders: null,
	pronouns: [1],
	hivStatus: 2,
	sexualHealth: [1],
	vaccines: null,
	grindrTribes: [4],
	socialNetworks: {
		instagram: { userId: "alex" },
		twitter: { userId: null },
	},
	approximateDistance: false,
	showDistance: true,
} as unknown as Profile;

const looks = looksOf(profile);

beforeEach(() => {
	vi.resetAllMocks();
	api.getProfile.mockResolvedValue(profile);
	api.getProfileUploadedPhotos.mockResolvedValue({
		medias: [media("c"), media("d", 0)],
	});
	vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("changing the profile to a mood", () => {
	it("sends nothing when the profile looks like it already", async () => {
		const result = await wear({
			profileId: 7,
			looks: { ...looks, lookingFor: [3, 2] },
		});
		expect(wornWithoutTrouble(result)).toBe(true);
		expect(api.updateOwnProfile).not.toHaveBeenCalled();
		expect(api.saveProfilePhotos).not.toHaveBeenCalled();
	});

	it("keeps everything a mood does not change", async () => {
		await wear({
			profileId: 7,
			looks: { ...looks, aboutMe: "In charge today", sexualPosition: 1 },
		});
		const [{ profile: sent }] = api.updateOwnProfile.mock.calls[0] as [
			{ profile: Record<string, unknown> },
		];
		expect(sent).toMatchObject({
			...{ aboutMe: "In charge today", sexualPosition: 1 },
			...{ displayName: "Alex", age: 40, height: 180, weight: 80_000 },
			...{ hivStatus: 2, sexualHealth: [1], grindrTribes: [4] },
			...{ pronouns: [1], genders: [], vaccines: [] },
			socialNetworks: {
				instagram: { userId: "alex" },
				twitter: undefined,
			},
		});
		expect(api.saveProfilePhotos).not.toHaveBeenCalled();
	});

	it("chooses among the photos on Grindr, and says what is gone", async () => {
		const result = await wear({
			profileId: 7,
			looks: { ...looks, photos: ["c", "gone", "d", "a"] },
		});
		expect(api.saveProfilePhotos).toHaveBeenCalledWith({
			cacheProfileId: 7,
			mediaHashes: ["c", "d", "a"],
		});
		expect(result.photos).toEqual({ ok: true, gone: 1, inReview: 1 });
		expect(wornWithoutTrouble(result)).toBe(false);
		expect(api.updateOwnProfile).not.toHaveBeenCalled();
	});

	it("never leaves the profile without a photo", async () => {
		const gone = await wear({
			profileId: 7,
			looks: { ...looks, photos: ["gone"] },
		});
		expect(gone.photos).toEqual({ ok: false, gone: 1, inReview: 0 });
		await wear({
			profileId: 7,
			looks: { ...looks, photos: [], aboutMe: "New" },
		});
		expect(api.saveProfilePhotos).not.toHaveBeenCalled();
	});

	it("still changes the photos when Grindr refuses a word", async () => {
		const rejected = [{ field: "about_me" as const, terms: ["word"] }];
		api.updateOwnProfile.mockRejectedValue(
			new ProfileModerationError(rejected),
		);
		const result = await wear({
			profileId: 7,
			looks: { ...looks, aboutMe: "word", photos: ["b", "a"] },
		});
		expect(result.texts).toEqual({ ok: false, rejected });
		expect(api.saveProfilePhotos).toHaveBeenCalledOnce();
		expect(result.before).toEqual(looks);
	});
});

it("starts with the positions that fit", () => {
	expect(gridFor(SexualPosition.Bottom).positions).toContain(
		SexualPosition.Top,
	);
	expect(gridFor(SexualPosition.Top).positions).toContain(
		SexualPosition.Bottom,
	);
	expect(gridFor(null)).toMatchObject({
		positionEnabled: false,
		ageEnabled: false,
	});
});
