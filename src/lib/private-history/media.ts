import { convertFileSrc } from "@tauri-apps/api/core";

/** Answers only while the history is open. */
export function privateMediaUrl({
	id,
	small = false,
}: {
	id: string;
	small?: boolean;
}): string {
	return convertFileSrc(`p${id}${small ? ".small" : ""}`, "ogmedia");
}
