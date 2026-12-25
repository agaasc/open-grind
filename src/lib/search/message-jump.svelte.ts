import { registerAccountCache } from "#lib/api/account-caches.ts";

export type JumpTarget = {
	conversationId: string;
	messageId: string;
	/** What was searched for, to underline it. */
	text: string;
};

class MessageJump {
	target: JumpTarget | null = $state.raw(null);

	to(target: JumpTarget): void {
		this.target = target;
	}

	clear(target: JumpTarget): void {
		if (this.target === target) this.target = null;
	}

	forget(): void {
		this.target = null;
	}
}

/** The message a chat should open at, set by a search result. */
export const messageJump = new MessageJump();
registerAccountCache({ reset: () => messageJump.forget() });
