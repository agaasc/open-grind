export const textsChoices = [
	"texted",
	"notTexted",
	"replied",
	"noReply",
] as const;
export type TextsChoice = (typeof textsChoices)[number];

/** Everyone in the inbox was texted, so there these two say nothing. */
export const inboxTextsChoices = ["replied", "noReply"] as const;

/** `replied` is null when we never wrote to him, or it is not known. */
export function passesTextsFilter({
	choice,
	texted,
	replied,
}: {
	choice: TextsChoice | null;
	texted: boolean;
	replied: boolean | null;
}): boolean {
	switch (choice) {
		case null:
			return true;
		case "texted":
			return texted;
		case "notTexted":
			return !texted;
		case "replied":
			return replied === true;
		case "noReply":
			return replied === false;
	}
}
