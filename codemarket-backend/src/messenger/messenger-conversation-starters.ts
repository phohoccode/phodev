export const MESSENGER_STARTER_PAYLOADS = {
  SEARCH_PRODUCTS: "PHODEV_SEARCH_PRODUCTS",
  MY_ORDERS: "PHODEV_MY_ORDERS",
  PAYMENT_HELP: "PHODEV_PAYMENT_HELP",
  HUMAN_SUPPORT: "PHODEV_HUMAN_SUPPORT",
} as const;

export type MessengerStarterPayload =
  (typeof MESSENGER_STARTER_PAYLOADS)[keyof typeof MESSENGER_STARTER_PAYLOADS];

export type MessengerStarterIntent =
  | "SEARCH_PRODUCTS"
  | "MY_ORDERS"
  | "PAYMENT_HELP"
  | "HUMAN_SUPPORT";

type MessengerStarter = {
  intent: MessengerStarterIntent;
  question: string;
  messageText: string;
};

export const MESSENGER_STARTERS: Readonly<
  Record<MessengerStarterPayload, MessengerStarter>
> = {
  [MESSENGER_STARTER_PAYLOADS.SEARCH_PRODUCTS]: {
    intent: "SEARCH_PRODUCTS",
    question: "Tìm source code",
    messageText: "Tôi muốn tìm source code.",
  },
  [MESSENGER_STARTER_PAYLOADS.MY_ORDERS]: {
    intent: "MY_ORDERS",
    question: "Kiểm tra đơn hàng",
    messageText: "Tôi muốn kiểm tra các đơn hàng của mình.",
  },
  [MESSENGER_STARTER_PAYLOADS.PAYMENT_HELP]: {
    intent: "PAYMENT_HELP",
    question: "Hướng dẫn thanh toán",
    messageText: "Hướng dẫn tôi thanh toán trên CodeMarket.",
  },
  [MESSENGER_STARTER_PAYLOADS.HUMAN_SUPPORT]: {
    intent: "HUMAN_SUPPORT",
    question: "Gặp nhân viên hỗ trợ",
    messageText: "Tôi muốn gặp nhân viên hỗ trợ.",
  },
};

export function getMessengerStarter(payload: string) {
  return MESSENGER_STARTERS[payload as MessengerStarterPayload];
}
