import type { ApiResponseMessage } from "#lib/model/messaging/messages.ts";

export type ChatChange =
	| { type: "message"; message: ApiResponseMessage }
	| { type: "messageUnsent"; conversationId: string; messageId: string }
	| { type: "messageDeleted"; conversationId: string; messageId: string }
	| { type: "chatDeleted"; conversationId: string }
	| { type: "readerBusy" };

/** Deleted here by the person, so nobody has to ask why it is gone. */
const deletedHere = new Set<string>();
export const markDeletedHere = (id: string) => void deletedHere.add(id);
export const wasDeletedHere = (id: string) => deletedHere.has(id);

type Listener = (change: ChatChange) => void;

const listeners = new Set<Listener>();

export function onChatChange(listener: Listener): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

/**
 * The only thing the rest of the app calls. It never throws, so a fault in the
 * cache can't break sending, unsending or deleting.
 */
export function noteChatChange(change: ChatChange): void {
	for (const listener of listeners) {
		try {
			listener(change);
		} catch (error) {
			console.error("Could not note a chat change", error);
		}
	}
}
