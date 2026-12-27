import {
	checkPermissions,
	requestPermissions,
} from "@tauri-apps/plugin-geolocation";

/** A rough location is enough, it is never looked at. */
export async function mayUseLocation(): Promise<boolean> {
	if (__DEMO__) return true;
	let { coarseLocation } = await checkPermissions();
	if (
		coarseLocation === "prompt" ||
		coarseLocation === "prompt-with-rationale"
	)
		({ coarseLocation } = await requestPermissions(["location"]));
	return coarseLocation === "granted";
}
