import { createContext } from "svelte";

import { accountScoped } from "#lib/api/account-caches.ts";
import { showIncomingMessageToast } from "#lib/components/incoming-message-toast/incoming-message-toast-manager.ts";
import { nameFor } from "#lib/details/details.svelte.ts";
import { announceMessage } from "#lib/push/announce.ts";
import { localNoticesOn } from "#lib/push/local-notices.ts";
import {
	withdrawChatNotification,
	withdrawShownReadChats,
} from "#lib/push/chat-withdrawals.ts";
import { ConversationsState } from "./conversations-state.svelte";

export const [getConversations, setConversations] =
	createContext<ConversationsState>();

export const getOrCreateConversationsState = accountScoped(
	(profileId) =>
		new ConversationsState({
			ourProfileId: profileId,
			onIncomingMessage: ({ message, conversation, inView }) => {
				const name = nameFor(
					conversation.data.participants[0]?.profileId,
					conversation.data.name,
				);
				announceMessage({
					message,
					sender: name ?? "",
					from: {
						profileId: conversation.data.participants[0]?.profileId,
						mediaHash:
							conversation.data.participants[0]
								?.primaryMediaHash ?? null,
					},
				});
				// The notification has told it already.
				if (inView || (document.hidden && localNoticesOn())) return;
				showIncomingMessageToast({
					message,
					sender: {
						name: name ?? "",
						profileId: conversation.data.participants[0]?.profileId,
						avatarMediaHash:
							conversation.data.participants[0]
								?.primaryMediaHash ?? null,
					},
					conversationId: conversation.data.conversationId,
				});
			},
			onConversationRead: (conversationId) =>
				withdrawChatNotification({ conversationId }),
			onFetchedReads: (conversationIds) =>
				void withdrawShownReadChats(conversationIds),
		}),
);
