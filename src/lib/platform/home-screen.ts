import { invoke } from "@tauri-apps/api/core";

import budget from "#lib/assets/home-screen/budget.png";
import checklist from "#lib/assets/home-screen/checklist.png";
import converter from "#lib/assets/home-screen/converter.png";
import forecast from "#lib/assets/home-screen/forecast.png";
import notebook from "#lib/assets/home-screen/notebook.png";
import planner from "#lib/assets/home-screen/planner.png";
import scanner from "#lib/assets/home-screen/scanner.png";
import timer from "#lib/assets/home-screen/timer.png";
import { currentPlatform } from "./os";

/** A name always comes with its own picture. */
export const homeScreenPairs = [
	{ id: "planner", name: "Planner", picture: planner },
	{ id: "checklist", name: "Checklist", picture: checklist },
	{ id: "notebook", name: "Notebook", picture: notebook },
	{ id: "converter", name: "Converter", picture: converter },
	{ id: "budget", name: "Budget", picture: budget },
	{ id: "timer", name: "Timer", picture: timer },
	{ id: "forecast", name: "Forecast", picture: forecast },
	{ id: "scanner", name: "Scanner", picture: scanner },
] as const;

export const LONGEST_HOME_SCREEN_NAME = 30;
const ICON_SIZE = 180;

export const homeScreenIconAvailable = (): boolean =>
	currentPlatform() === "ios";

type Picture = { preset: string } | { own: string };

/** Opens Safari with the profile that adds the icon. */
export async function addHomeScreenIcon({
	name,
	picture,
}: {
	name: string;
	picture: Picture;
}): Promise<void> {
	await invoke("home_screen_icon_add", { name, picture });
}

/** The middle of a photo as a square icon, as a data URL. */
export async function iconFromPhoto(file: File): Promise<string> {
	const photo = await createImageBitmap(file);
	try {
		const canvas = document.createElement("canvas");
		canvas.width = ICON_SIZE;
		canvas.height = ICON_SIZE;
		const context = canvas.getContext("2d");
		if (context === null) throw new Error("No canvas to draw the icon on");
		const side = Math.min(photo.width, photo.height);
		context.drawImage(
			photo,
			(photo.width - side) / 2,
			(photo.height - side) / 2,
			side,
			side,
			0,
			0,
			ICON_SIZE,
			ICON_SIZE,
		);
		return canvas.toDataURL("image/png");
	} finally {
		photo.close();
	}
}

export const base64Of = (dataUrl: string): string =>
	dataUrl.slice(dataUrl.indexOf(",") + 1);
