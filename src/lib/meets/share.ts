/** Hands a text to the share sheet, or copies it where there is none. */
export async function shareText(
	text: string,
): Promise<"shared" | "copied" | "closed"> {
	if (typeof navigator.share === "function") {
		try {
			await navigator.share({ text });
			return "shared";
		} catch (error) {
			if (error instanceof DOMException && error.name === "AbortError")
				return "closed";
			console.error(error);
		}
	}
	await navigator.clipboard.writeText(text);
	return "copied";
}
