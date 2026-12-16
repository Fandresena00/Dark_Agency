import type { Message } from "@/lib/crm-store";

/** Plateforme externe qui gère le paiement. À remplacer par l'URL réelle. */
export const PAYMENT_BASE_URL = "https://pay.dark-agency.app/m";

export function buildPaymentLink(assetId: string) {
  return `${PAYMENT_BASE_URL}/${assetId.slice(0, 8)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function formatSize(bytes: number) {
  if (bytes >= 1_000_000)
    return `${(bytes / 1_000_000).toFixed(1).replace(".", ",")} Mo`;
  return `${Math.max(1, Math.round(bytes / 1000))} Ko`;
}

export function mediaForModel<T extends { modelId: string }>(
  assets: T[],
  modelId: string,
) {
  return assets.filter((asset) => asset.modelId === modelId);
}

export function unlockPurchasedMedia(messages: Message[], messageId: string) {
  return messages.map((message) =>
    message.id === messageId &&
    message.mediaId &&
    message.price &&
    !message.unlocked
      ? { ...message, unlocked: true }
      : message,
  );
}

export function isMessagePurchase(message: Message) {
  return (
    message.from === "agent" &&
    Boolean(message.price) &&
    (!message.mediaId || message.unlocked)
  );
}

export function purchaseHistory(messages: Message[]) {
  return messages.filter(isMessagePurchase).sort((a, b) => b.at - a.at);
}

export function purchasedMediaIds(messages: Message[]) {
  return new Set(
    messages
      .filter((message) => message.mediaId && message.price && message.unlocked)
      .map((message) => message.mediaId!),
  );
}

export function sentMediaIds(messages: Message[]) {
  return new Set(
    messages
      .filter((message) => message.from === "agent" && message.mediaId)
      .map((message) => message.mediaId!),
  );
}
