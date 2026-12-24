export type AuthUser = {
  id: string;
  username: string;
  email: string | null;
  name: string | null;
  role: "SUPER_ADMIN" | "ADMIN" | "MANAGER" | "CHATTEUR" | "VIRTUAL_ASSISTANT";
  forcePasswordChange: boolean;
};

export type AccountRole = AuthUser["role"];

export type ManagedUser = {
  id: string;
  username: string;
  email: string | null;
  name: string | null;
  role: AccountRole;
  isActive: boolean;
  forcePasswordChange: boolean;
  createdAt: string;
};

export type WorkspaceTeamMember = Pick<
  ManagedUser,
  "id" | "username" | "name" | "role" | "isActive"
> & {
  walletAddress: string | null;
  walletCurrency: "USDC" | "USDT";
  autoWithdraw: boolean;
};

export type WorkspaceScript = {
  id: string;
  title: string;
  text: string;
  ownerId: string;
  scope: "GLOBAL" | "PERSONAL";
};

export type WorkspaceShift = {
  id: string;
  date: string;
  position: "CHATTEUR" | "VIRTUAL_ASSISTANT";
  start: string;
  end: string;
  userId: string;
  user: Pick<WorkspaceTeamMember, "id" | "name" | "username">;
};

export type WorkspaceSale = {
  id: string;
  at: number;
  amount: number;
  label: string;
  agentId: string;
  agentName: string;
  agentUsername: string;
  agentRole: "CHATTEUR" | "VIRTUAL_ASSISTANT";
  fan: string;
  fanProfileUrl?: string | null;
  mediaId?: string | null;
  modelId?: string | null;
};

export type WorkspacePayout = {
  id: string;
  memberId: string;
  at: number;
  amountEur: number;
  amountUsd: number;
  currency: "USDC" | "USDT";
  network: "Solana";
  address: string;
  status: "pending" | "paid" | "failed";
  txHash?: string | null;
};

export type WorkspaceInvoice = {
  id: string;
  number: string;
  memberId: string;
  memberName: string;
  memberLogin: string;
  at: number;
  periodStart: number;
  periodEnd: number;
  lines: { label: string; amountEur: number }[];
  totalEur: number;
  totalUsd: number;
  currency: "USDC" | "USDT";
  address?: string | null;
};

export type WorkspaceMedia = {
  id: string;
  modelId: string;
  name: string;
  kind: "image" | "video";
  mimeType: string;
  size: number;
  createdAt: number;
  url: string;
};

export type PpvPrice = { id: string; mediaId: string; chatterId: string; priceUsd: string; isActive: boolean };
export type PpvOrder = { id: string; socialMediaId: string; conversationId: string; mediaId: string; chatterId: string; priceUsd: string; status: "PENDING" | "PAID" | "EXPIRED" | "CANCELLED"; createdAt: string; unlockedAt: string | null; media?: { id: string; name: string }; payments?: Payment[] };
export type Payment = { id: string; orderId: string | null; provider: "NOWPAYMENTS"; status: string; providerInvoiceId: string | null; providerPaymentId: string | null; invoiceUrl: string | null; amountUsd: string; cryptoCurrency: string | null; cryptoPaid: string | null; netReceivedAmount: string | null; netReceivedCurrency: string | null; transactionHash: string | null; providerCreatedAt: string | null; providerUpdatedAt: string | null; expiresAt: string | null; isHistoricalImport: boolean; createdAt: string; updatedAt: string; order?: PpvOrder & { chatter?: Pick<AuthUser, "id" | "username" | "name">; conversation?: { id: string; title: string | null; username: string | null; telegramPeerId: string }; media?: { id: string; name: string } } };
export type PaymentPage = { items: Payment[]; total: number; page: number; limit: number };
export type PaymentSyncRun = { id: string; provider: "NOWPAYMENTS"; kind: string; status: "RUNNING" | "COMPLETED" | "FAILED"; windowStart: string; windowEnd: string; currentPage: number; importedCount: number; lastError: string | null; completedAt: string | null; createdAt: string };

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"
).replace(/\/$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(20_000),
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = Array.isArray(body?.message)
      ? body.message.join(" ")
      : body?.message;
    throw new Error(message || "Une erreur est survenue. Réessaie.");
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export type TelegramAccount = {
  id: string;
  platform: "TELEGRAM";
  displayName: string | null;
  phoneNumber: string;
  telegramUserId: string | null;
  modelId: string | null;
  model: CreatorModel | null;
  connected: boolean;
  createdAt: string;
  updatedAt: string;
  profilePhotoUrl: string | null;
};

export type CreatorModel = {
  id: string;
  name: string;
  description: string | null;
  languages?: string | null;
  availability?: string | null;
  notes?: string | null;
};

export type AvailableMediaModel = CreatorModel & { socialMedia: { id: string; displayName: string | null; phoneNumber: string; telegramUserId: string | null; telegramSync: { status: string } | null } | null; synchronized: boolean };

export type TelegramDialog = {
  conversationId: string | null;
  profilePhotoUrl: string | null;
  peerId: string;
  title: string;
  unreadCount: number;
  isUser: boolean;
  isGroup: boolean;
  isChannel: boolean;
  lastMessage: {
    id: number;
    text: string;
    date: number;
    outgoing: boolean;
    mediaType?: "image" | "video" | null;
    mediaMimeType?: string | null;
    isNotification?: boolean;
    notificationText?: string | null;
  } | null;
};

export type TelegramMessage = {
  id: number;
  text: string;
  date: number;
  outgoing: boolean;
  senderId: string | null;
  replyToMessageId: number | null;
  mediaType?: "image" | "video" | null;
  mediaMimeType?: string | null;
  isNotification?: boolean;
  notificationText?: string | null;
};

export type TelegramQueueEntry = {
  id: string;
  userId: string;
  socialMediaId: string;
  peerId: string;
  isPinned: boolean;
  lastActivityAt: string;
  createdAt: string;
  user: Pick<AuthUser, "id" | "username" | "name" | "role">;
};

type TelegramLoginResult = {
  connected: boolean;
  requiresPassword?: boolean;
  socialMediaId?: string;
  user?: {
    id: string | null;
    username: string | null;
    firstName: string | null;
    lastName: string | null;
  };
};

export function getTelegramAccounts() {
  return request<TelegramAccount[]>("/telegram/accounts");
}

export function getCreatorModels() {
  return request<CreatorModel[]>("/models");
}

export function getAvailableMediaModels() { return request<AvailableMediaModel[]>("/admin/models/available"); }

export type CreatorModelInput = {
  name: string;
  description?: string;
  languages?: string;
  availability?: string;
  notes?: string;
};

export function createCreatorModel(input: CreatorModelInput) {
  return request<CreatorModel>("/models", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCreatorModel(id: string, input: CreatorModelInput) {
  return request<CreatorModel>(`/models/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateTelegramAccountModel(id: string, modelId: string) {
  return request<Pick<TelegramAccount, "id" | "modelId" | "model">>(
    `/telegram/${id}/model`,
    { method: "PATCH", body: JSON.stringify({ modelId }) },
  );
}

export function getTelegramDialogs(id: string) {
  return request<TelegramDialog[]>(`/telegram/${id}/dialogs`);
}

export function getTelegramQueue() {
  return request<TelegramQueueEntry[]>("/telegram/queue");
}

export function addTelegramQueueEntry(socialMediaId: string, peerId: string) {
  return request<TelegramQueueEntry>("/telegram/queue", {
    method: "POST",
    body: JSON.stringify({ socialMediaId, peerId }),
  });
}

export function updateTelegramQueueEntry(id: string, isPinned: boolean) {
  return request<TelegramQueueEntry>(`/telegram/queue/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ isPinned }),
  });
}

export function recordTelegramQueueActivity(id: string) {
  return request<{ active: boolean }>(`/telegram/queue/${id}/activity`, {
    method: "POST",
  });
}

export function removeTelegramQueueEntry(id: string) {
  return request<{ removed: boolean }>(`/telegram/queue/${id}`, {
    method: "DELETE",
  });
}

export function getTelegramMessages(
  id: string,
  peerId: string,
  limit = 30,
  beforeId?: number,
) {
  return request<TelegramMessage[]>(
    `/telegram/${id}/dialogs/${encodeURIComponent(peerId)}/messages?limit=${limit}${beforeId ? `&beforeId=${beforeId}` : ""}`,
  );
}

export async function getTelegramMessageMedia(
  accountId: string,
  peerId: string,
  messageId: string,
) {
  const response = await fetch(
    `${API_URL}/telegram/${accountId}/dialogs/${encodeURIComponent(peerId)}/messages/${encodeURIComponent(messageId)}/media`,
    { credentials: "include", signal: AbortSignal.timeout(20_000) },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = Array.isArray(body?.message)
      ? body.message.join(" ")
      : body?.message;
    throw new Error(message || "Impossible de charger le média Telegram.");
  }
  return response.blob();
}

export function displayTelegramMessageText(text: string) {
  if (
    /this message couldn't be displayed on your device due to copyright infringement\.?/i.test(
      text.trim(),
    )
  ) {
    return "Contenu indisponible : Telegram l’a bloqué pour des raisons de droits d’auteur.";
  }
  return text;
}

export function sendTelegramMessage(
  id: string,
  peerId: string,
  message: string,
  clientRequestId?: string,
) {
  return request<Pick<TelegramMessage, "id" | "text" | "date" | "outgoing"> & { deliveryStatus: "SENT"; clientRequestId: string }>(
    `/telegram/${id}/messages`,
    { method: "POST", body: JSON.stringify({ peerId, message, clientRequestId }) },
  );
}

export function startTelegramLogin(input: {
  phoneNumber: string;
  displayName?: string;
}) {
  return request<{
    codeSent: boolean;
    delivery: "sms" | "telegram" | "email";
    expiresInSeconds: number;
  }>("/telegram/login/start", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function verifyTelegramLogin(input: {
  phoneNumber: string;
  code: string;
  emailCode?: string;
}) {
  return request<TelegramLoginResult>("/telegram/login/verify", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function verifyTelegramTwoFactor(input: {
  phoneNumber: string;
  password: string;
}) {
  return request<TelegramLoginResult>("/telegram/login/2fa", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function disconnectTelegramAccount(id: string) {
  return request<{ disconnected: boolean; socialMediaId: string }>(
    `/telegram/${id}`,
    { method: "DELETE" },
  );
}

export async function signIn(username: string, password: string) {
  const result = await request<{ user: AuthUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  return result.user;
}

export async function getCurrentUser() {
  try {
    return await request<AuthUser>("/auth/me");
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes("Unauthorized")) {
      throw error;
    }
  }

  try {
    await request<void>("/auth/refresh", { method: "POST" });
    return await request<AuthUser>("/auth/me");
  } catch {
    return null;
  }
}

export async function signOut() {
  try {
    await request<{ success: boolean }>("/auth/logout", { method: "POST" });
  } catch {
    // Local logout must still complete when the API is unavailable.
  }
}

export function getUsers() {
  return request<ManagedUser[]>("/users?page=1&limit=100");
}

export function getWorkspaceTeam() {
  return request<WorkspaceTeamMember[]>("/workspace/team");
}

export function getWorkspaceWallet() {
  return request<{
    walletAddress: string | null;
    walletCurrency: "USDC" | "USDT";
    autoWithdraw: boolean;
  }>("/workspace/wallet");
}

export function updateWorkspaceWallet(input: {
  address: string;
  currency: "USDC" | "USDT";
  autoWithdraw?: boolean;
}) {
  return request<{
    walletAddress: string | null;
    walletCurrency: "USDC" | "USDT";
    autoWithdraw: boolean;
  }>("/workspace/wallet", { method: "PATCH", body: JSON.stringify(input) });
}

export function getWorkspacePayouts() {
  return request<WorkspacePayout[]>("/workspace/payouts");
}

export function createWorkspacePayout(input: {
  amountUsd: number;
  currency: "USDC" | "USDT";
}) {
  return request<WorkspacePayout>("/workspace/payouts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getWorkspaceInvoices() {
  return request<WorkspaceInvoice[]>("/workspace/invoices");
}

export function createWorkspaceInvoice(input: {
  memberId: string;
  periodStart: number;
}) {
  return request<WorkspaceInvoice>("/workspace/invoices", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getWorkspaceMedia() {
  return request<WorkspaceMedia[]>("/workspace/media");
}

export async function uploadWorkspaceMedia(modelId: string, file: File) {
  const form = new FormData();
  form.set("modelId", modelId);
  form.set("file", file);
  const response = await fetch(`${API_URL}/workspace/media`, {
    method: "POST",
    body: form,
    credentials: "include",
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = Array.isArray(body?.message)
      ? body.message.join(" ")
      : body?.message;
    throw new Error(message || "Impossible d’importer ce média.");
  }
  return response.json() as Promise<WorkspaceMedia>;
}

export function deleteWorkspaceMedia(id: string) {
  return request<{ deleted: boolean; id: string }>(`/workspace/media/${id}`, {
    method: "DELETE",
  });
}

export function getWorkspaceScripts() {
  return request<WorkspaceScript[]>("/workspace/scripts");
}

export function createWorkspaceScript(input: {
  title: string;
  text: string;
  scope: "GLOBAL" | "PERSONAL";
}) {
  return request<WorkspaceScript>("/workspace/scripts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteWorkspaceScript(id: string) {
  return request<{ deleted: boolean; id: string }>(`/workspace/scripts/${id}`, {
    method: "DELETE",
  });
}

export function getWorkspaceShifts(from: string, to: string) {
  return request<WorkspaceShift[]>(
    `/workspace/shifts?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  ).then((shifts) =>
    shifts.map((shift) => ({ ...shift, date: shift.date.slice(0, 10) })),
  );
}

export function createWorkspaceShift(input: {
  userId: string;
  date: string;
  position: WorkspaceShift["position"];
  start: string;
  end: string;
}) {
  return request<WorkspaceShift>("/workspace/shifts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteWorkspaceShift(id: string) {
  return request<{ deleted: boolean; id: string }>(`/workspace/shifts/${id}`, {
    method: "DELETE",
  });
}

export function getWorkspaceSales(from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const suffix = params.size ? `?${params.toString()}` : "";
  return request<WorkspaceSale[]>(`/workspace/sales${suffix}`);
}

export function getPpvPrice(mediaId: string, socialMediaId: string, conversationId: string) { return request<PpvPrice>(`/ppv/prices/${mediaId}?${new URLSearchParams({ socialMediaId, conversationId })}`); }
export function createPpvOrder(input: { socialMediaId: string; conversationId: string; mediaId: string }) { return request<PpvOrder>("/ppv/orders", { method: "POST", body: JSON.stringify(input) }); }
export function createPpvPaymentLink(orderId: string) { return request<{ orderId: string; paymentId: string; paymentUrl: string }>(`/ppv/orders/${orderId}/payment-link`, { method: "POST" }); }
export function getPayments(query: Record<string, string | number | undefined> = {}) {
  const params = new URLSearchParams(); Object.entries(query).forEach(([key, value]) => { if (value !== undefined && value !== "") params.set(key, String(value)); });
  return request<PaymentPage>(`/payments${params.size ? `?${params}` : ""}`);
}
export function getPayment(id: string) { return request<Payment>(`/payments/${id}`); }
export function getMySales(query: Record<string, string | number | undefined> = {}) { const params = new URLSearchParams(); Object.entries(query).forEach(([key, value]) => { if (value !== undefined && value !== "") params.set(key, String(value)); }); return request<{ items: unknown[]; summary: { totalGrossSales: string; successfulSalesCount: number; averageSaleAmount: string; netAgencyReceipts: string; pendingSales: number; conversionRate: string } }>(`/sales/me${params.size ? `?${params}` : ""}`); }
export function getAdminSales(query: Record<string, string | number | undefined> = {}) { const params = new URLSearchParams(); Object.entries(query).forEach(([key, value]) => { if (value !== undefined && value !== "") params.set(key, String(value)); }); return request<{ items: unknown[]; summary: { totalGrossSales: string; successfulSalesCount: number; averageSaleAmount: string; netAgencyReceipts: string; pendingSales: number; conversionRate: string } }>(`/admin/sales${params.size ? `?${params}` : ""}`); }
export function startPaymentHistoryImport() { return request<PaymentSyncRun>("/admin/payments/import-history", { method: "POST" }); }
export function getPaymentSyncRuns() { return request<PaymentSyncRun[]>("/admin/payments/sync-runs"); }
export function resumePaymentHistoryImport(id: string) { return request<PaymentSyncRun>(`/admin/payments/sync-runs/${id}/resume`, { method: "POST" }); }

export function createWorkspaceSale(
  input: Pick<WorkspaceSale, "at" | "amount" | "label" | "fan"> & {
    fanProfileUrl?: string;
    modelId?: string;
    mediaId?: string;
    userId?: string;
  },
) {
  return request<WorkspaceSale>("/workspace/sales", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createUser(input: {
  username: string;
  email?: string;
  name?: string;
  password: string;
  role: Exclude<AccountRole, "SUPER_ADMIN">;
}) {
  return request<ManagedUser>("/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateUser(
  id: string,
  input: Partial<Pick<ManagedUser, "username" | "email" | "name" | "role">>,
) {
  return request<ManagedUser>(`/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateUserStatus(id: string, isActive: boolean) {
  return request<ManagedUser>(`/users/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function deleteUser(id: string) {
  return request<{ deleted: boolean; id: string }>(`/users/${id}`, {
    method: "DELETE",
  });
}

export function resetUserPassword(id: string) {
  return request<{ temporaryPassword: string; expiresAt: string }>(
    `/users/${id}/reset-password`,
    { method: "POST" },
  );
}
