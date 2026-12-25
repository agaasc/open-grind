import { createContext, onDestroy, type Snippet } from "svelte";

class SubpageActions {
	snippet: Snippet | null = $state(null);
	/** Read at once: while one page replaces another, the state lags behind. */
	owner: Snippet | null = null;
}

const [getSubpageActions, setSubpageActionsContext] =
	createContext<SubpageActions>();

export function provideSubpageActions(): SubpageActions {
	return setSubpageActionsContext(new SubpageActions());
}

export function setSubpageActions(snippet: Snippet): void {
	const actions = getSubpageActions();
	actions.owner = snippet;
	actions.snippet = snippet;
	onDestroy(() => {
		if (actions.owner !== snippet) return;
		actions.owner = null;
		actions.snippet = null;
	});
}
