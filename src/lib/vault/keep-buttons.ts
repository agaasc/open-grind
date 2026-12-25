import type PhotoSwipeLightbox from "photoswipe/lightbox";

import { t } from "#lib/i18n/index.ts";

const icon = (path: string) =>
	`<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 256 256" width="32" height="32"><path d="${path}"/></svg>`;
const DOWNLOAD = icon(
	"M224,144v64a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V144a12,12,0,0,1,24,0v48H200V144a12,12,0,0,1,24,0Zm-104.5,8.5a12,12,0,0,0,17,0l40-40a12,12,0,0,0-17-17L140,115V32a12,12,0,0,0-24,0v83L96.500,95.500a12,12,0,0,0-17,17Z",
);
const VAULT = icon(
	"M216,36H40A20,20,0,0,0,20,56V192a20,20,0,0,0,20,20H52v12a12,12,0,0,0,24,0V212H180v12a12,12,0,0,0,24,0V212h12a20,20,0,0,0,20-20V56A20,20,0,0,0,216,36Zm-4,152H44V60H212ZM128,172a48,48,0,1,0-48-48A48,48,0,0,0,128,172Zm0-72a24,24,0,1,1-24,24A24,24,0,0,1,128,100Z",
);

/** Two buttons at the top of an album: keep all of it, or this one. */
export function applyKeepButtons(
	lightbox: PhotoSwipeLightbox,
	{ all, one }: { all: () => void; one: (index: number) => void },
): void {
	lightbox.on("uiRegister", () => {
		const ui = lightbox.pswp?.ui;
		ui?.registerElement({
			...{ name: "keep-one", order: 7, isButton: true, html: DOWNLOAD },
			ariaLabel: t("added.vault.keep.photo"),
			onClick: (_event, _element, pswp) => one(pswp.currIndex),
		});
		ui?.registerElement({
			...{ name: "keep-all", order: 7, isButton: true, html: VAULT },
			ariaLabel: t("added.vault.keep.action"),
			onClick: () => all(),
		});
	});
}
