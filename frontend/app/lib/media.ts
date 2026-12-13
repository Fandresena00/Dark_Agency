import type { Message } from "@/lib/crm-store";

export function mediaForModel<T extends { modelId: string }>(assets: T[], modelId: string) {
  return assets.filter((asset) => asset.modelId === modelId);
}

export function unlockPurchasedMedia(messages: Message[], messageId: string) {
  return messages.map((message) =>
    message.id === messageId && message.mediaId && message.price && !message.unlocked
      ? { ...message, unlocked: true }
      : message,
  );
}

export function isMessagePurchase(message: Message) {
  return message.from === "agent" && Boolean(message.price) && (!message.mediaId || message.unlocked);
}

export function purchaseHistory(messages: Message[]) {
  return messages.filter(isMessagePurchase).sort((a, b) => b.at - a.at);
}

export function purchasedMediaIds(messages: Message[]) {
  return new Set(messages.filter((message) => message.mediaId && message.price && message.unlocked).map((message) => message.mediaId!));
}

export function sentMediaIds(messages: Message[]) {
  return new Set(messages.filter((message) => message.from === "agent" && message.mediaId).map((message) => message.mediaId!));
}
