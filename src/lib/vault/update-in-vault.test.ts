import { describe, expect, it, vi } from "vitest";

import { vaultKnown } from "./known.svelte";
import type { VaultGroup } from "./model";
import { type Saving, updateInVault } from "./saving";
import { vault } from "./vault.svelte";

describe("an album of the vault that is opened", () => {
	const source = (origin: string) => ({ origin, url: "u", video: false });
	function album(albumId: number, origins: string[]) {
		const group: VaultGroup = {
			...{ id: `received-${albumId}`, source: "received", title: null },
			...{ profilePhotos: false, person: "Theo", profileId: 2 },
		};
		vaultKnown.replace([{ group, origin: "1" }]);
		const load = vi.fn(() =>
			Promise.resolve({ group, sources: origins.map(source) }),
		);
		const saving: Saving = { album: true, groupId: group.id, load };
		return { load, open: () => updateInVault({ saving, origins }) };
	}

	it("gets what is new in it", async () => {
		const unlock = vi.spyOn(vault, "unlock").mockResolvedValue();
		const keep = vi
			.spyOn(vault, "keep")
			.mockResolvedValue({ saved: 1, failed: 0, bytes: 0 });
		const same = album(5, ["1"]);
		await same.open();
		// Nothing new, so nobody has to ask Face ID.
		expect(unlock).not.toHaveBeenCalled();
		expect(same.load).not.toHaveBeenCalled();
		const more = album(5, ["1", "2"]);
		await more.open();
		expect(keep).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ id: "received-5" }),
			[source("1"), source("2")],
		);
	});

	it("does not ask again after a no", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const unlock = vi.spyOn(vault, "unlock").mockReset();
		unlock.mockRejectedValue(new Error("no"));
		const more = album(6, ["1", "2"]);
		await more.open();
		await more.open();
		expect(unlock).toHaveBeenCalledOnce();
		expect(more.load).not.toHaveBeenCalled();
	});
});
