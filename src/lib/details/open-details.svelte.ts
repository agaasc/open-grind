/** His details, opened from one of his messages. */
export const detailsFromChat = $state<{
	/** The message that says it. */
	quote: string | null;
}>({ quote: null });

export const detailsHref = (profileId: number): string =>
	`/settings/details/${profileId}`;
