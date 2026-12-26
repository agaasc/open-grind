import { mount, unmount } from "svelte";
import { toast } from "svelte-sonner";
import type PhotoSwipeLightbox from "photoswipe/lightbox";

import SavePanel from "#lib/components/vault/SavePanel.svelte";
import { formatClockTime, formatDate } from "#lib/i18n/format.ts";
import { type MessageKey, t } from "#lib/i18n/index.ts";
import { canSave, type NoSaving, type Saving } from "./saving";

const DOWNLOAD =
	'<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 256 256" width="32" height="32"><path d="M224,144v64a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V144a12,12,0,0,1,24,0v48H200V144a12,12,0,0,1,24,0Zm-104.5,8.5a12,12,0,0,0,17,0l40-40a12,12,0,0,0-17-17L140,115V32a12,12,0,0,0-24,0v83L96.5,95.5a12,12,0,0,0-17,17Z"/></svg>';

const NO_SAVING = {
	limited: "added.vault.save.limited",
	ONCE: "added.vault.save.once",
	TEN_MINUTES: "added.vault.save.tenMinutes",
	ONE_HOUR: "added.vault.save.oneHour",
	ONE_DAY: "added.vault.save.oneDay",
	UNKNOWN: "added.vault.save.unknown",
} as const satisfies Record<Extract<NoSaving, string>, MessageKey>;

function whyNot(reason: NoSaving): string {
	if (typeof reason === "string") return t(NO_SAVING[reason]);
	const at = (date: number) =>
		`${formatDate({ date, preset: "monthDay" })}, ${formatClockTime(date)}`;
	return t("added.vault.save.endDate", {
		shared: at(reason.shared),
		until: at(reason.until),
	});
}

/**
 * Save, at the top of an open photo, video or album. Where it can not be saved
 * the button says why, or people look for it in vain.
 */
export function applySaveButton(
	lightbox: PhotoSwipeLightbox,
	{
		saving,
		originAt = () => undefined,
	}: {
		saving: () => Saving | NoSaving;
		/** Which one of an album is shown. */
		originAt?: (index: number) => string | undefined;
	},
): void {
	const panel = $state<{ open: boolean }>({ open: false });
	lightbox.on("uiRegister", () => {
		const ui = lightbox.pswp?.ui;
		ui?.registerElement({
			...{ name: "save", order: 7, isButton: true, html: DOWNLOAD },
			ariaLabel: t("added.vault.save.button"),
			onClick: () => {
				const what = saving();
				if (canSave(what)) panel.open = !panel.open;
				else toast.info(whyNot(what));
			},
		});
		ui?.registerElement({
			name: "save-panel",
			appendTo: "root",
			onInit: (element, pswp) => {
				element.setAttribute("data-pswp-interactive", "");
				// Above everything in the viewer, the reply field included.
				Object.assign(element.style, {
					...{ position: "absolute", inset: "0", zIndex: "100" },
					pointerEvents: "none",
				});
				const shown = mount(SavePanel, {
					target: element,
					props: {
						panel,
						saving: () => {
							const what = saving();
							return canSave(what) ? what : null;
						},
						origin: () => originAt(pswp.currIndex),
					},
				});
				pswp.on("destroy", () => {
					panel.open = false;
					void unmount(shown);
				});
			},
		});
	});
}
