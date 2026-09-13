import type { MessengerStarterIntent } from "../messenger-conversation-starters";

export type MessengerTextMessage = {
  senderPsid: string;
  recipientPageId: string;
  mid: string;
  text: string;
  timestamp?: number;
  starterIntent?: MessengerStarterIntent;
};

export type MetaWebhookPayload = {
  object?: unknown;
  entry?: unknown;
};
