let current: number | null = null;

/** Whose Browse it is. */
export const accountOf = (): number | null => current;

export function setAccount(ourProfileId: number | null): void {
	current = ourProfileId;
}
