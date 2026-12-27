/** The window with his details, opened from one of his messages. */
export const detailsFromChat = $state<{
	open: boolean;
	/** The message that says it. */
	quote: string | null;
}>({ open: false, quote: null });
