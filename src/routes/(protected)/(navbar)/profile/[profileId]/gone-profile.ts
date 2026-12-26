import { chatCache } from "#lib/chat-cache/chat-cache.svelte.ts";
import { profileOf } from "#lib/chat-cache/model.ts";
import { conversationIdFor } from "#lib/chat/conversation-id.ts";
import { type Profile, profileSchema } from "#lib/model/users/profiles.ts";
import { oldChats } from "#lib/old-chats/old-chats.svelte.ts";
import { infoOf, type SavedProfile } from "#lib/saved-profiles/model.ts";

/**
 * The profile of someone Grindr shows no longer, as complete as this device
 * knows it: opened once, saved with the chat, or only seen in Browse.
 */
export function goneProfile({
	saved,
	ourProfileId,
}: {
	saved: SavedProfile;
	ourProfileId: number;
}): Profile | null {
	const whole = infoOf(saved);
	if (whole !== null) return whole;
	const id = conversationIdFor({ profileId: saved.id, ourProfileId });
	const chat =
		chatCache()?.chat(id) ??
		oldChats.account(ourProfileId)?.chats.find((one) => one.id === id);
	const fromChat = chat === undefined ? null : profileOf(chat);
	if (fromChat !== null) return fromChat;
	const { data } = profileSchema.safeParse({
		...{ profileId: saved.id, displayName: saved.name, age: saved.age },
		...{ showAge: saved.age !== null, isFavorite: saved.favorite },
	});
	return data ?? null;
}
