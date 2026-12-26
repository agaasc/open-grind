import { mount, unmount } from "svelte";
import type PhotoSwipeLightbox from "photoswipe/lightbox";

import VaultActions from "#lib/components/vault/VaultActions.svelte";
import { reservePhotoSwipeBottom } from "#lib/util/photoswipe/sizing.ts";

const HEIGHT = 84;

/** Save, share and delete under a photo of the vault. */
export function applyVaultActions(
	lightbox: PhotoSwipeLightbox,
	{
		idAt,
		onprofile,
	}: {
		idAt: (index: number) => string | null;
		/** Absent for what did not come from a profile. */
		onprofile?: (() => void) | undefined;
	},
): void {
	// The questions these buttons ask hold the focus themselves.
	lightbox.options.trapFocus = false;
	reservePhotoSwipeBottom(lightbox, { height: () => HEIGHT });
	lightbox.on("uiRegister", () => {
		lightbox.pswp?.ui?.registerElement({
			name: "vault-actions",
			appendTo: "root",
			onInit: (element, pswp) => {
				element.setAttribute("data-pswp-interactive", "");
				const actions = mount(VaultActions, {
					target: element,
					props: {
						...(onprofile && { onprofile }),
						ids: () => {
							const id = idAt(pswp.currIndex);
							return id === null ? [] : [id];
						},
					},
				});
				pswp.on("destroy", () => void unmount(actions));
			},
		});
	});
}
