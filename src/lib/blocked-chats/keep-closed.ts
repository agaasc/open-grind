import {
	isUnviewableProfileError,
	refreshProfile,
} from "#lib/api/users/profiles.ts";
import type { CachedChat } from "#lib/chat-cache/model.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { announceSeen } from "#lib/saved-profiles/seen.ts";

/** So that his picture and name are known when his profile is gone. */
export function noteFromChat({ profileId, name, photo }: CachedChat): void {
	if (profileId === null) return;
	announceSeen([
		{
			...{ id: profileId, name: name || null, age: undefined },
			...{ photos: photo === null ? [] : [photo], favorite: false },
			unlessKnown: true,
		},
	]);
}

/**
 * Keeps a chat that Grindr took away. Afterwards it asks why: when his profile
 * still opens nobody was blocked, the chat was deleted on another device.
 */
export async function keepClosedChat({
	ourProfileId: account,
	chat,
}: {
	ourProfileId: number;
	chat: CachedChat;
}): Promise<void> {
	await oldChats.load();
	const had = oldChats
		.account(account)
		?.chats.some(({ id }) => id === chat.id);
	await oldChats.take({ account, name: "", media: true, chat: chat.id });
	const { profileId } = chat;
	if (profileId === null) return;
	noteFromChat(chat);
	void refreshProfile(profileId)
		.then(() => (had ? undefined : oldChats.forget(account, chat.id)))
		.catch((error: unknown) => {
			// Says who blocked whom to all who listen. Otherwise it stays, too.
			if (!isUnviewableProfileError(error)) console.error(error);
		});
}
