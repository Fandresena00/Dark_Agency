export type Role = "admin" | "agent";
export type AccountRoleName =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "MANAGER"
  | "CHATTEUR"
  | "VIRTUAL_ASSISTANT";
export type Member = {
  id: string;
  name: string;
  login: string;
  role: Role;
  active: boolean;
  removed?: boolean;
  accountRole?: AccountRoleName | undefined;
  walletAddress?: string | undefined;
  walletCurrency?: "USDC" | "USDT" | undefined;
  autoWithdraw?: boolean | undefined;
};
export type ModelProfile = {
  id: string;
  name: string;
  description?: string | null | undefined;
  languages?: string | null | undefined;
  availability?: string | null | undefined;
  notes?: string | null | undefined;
};
/** `url` : aperçu local ou URL du stockage. Absent = visuel de remplacement. */
export type MediaAsset = {
  id: string;
  modelId: string;
  name: string;
  kind: "image" | "video";
  mimeType: string;
  size: number;
  createdAt: number;
  url?: string | undefined;
};
/** `link` : lien de paiement externe (média payant). Le fan ne reçoit que ce lien + un aperçu flouté. */
export type Message = {
  id: string;
  from: "fan" | "agent";
  text: string;
  at: number;
  price?: number | undefined;
  mediaId?: string | undefined;
  unlocked?: boolean | undefined;
  link?: string | undefined;
  telegramMediaType?: "image" | "video" | null | undefined;
  telegramMediaMimeType?: string | null | undefined;
  telegramAccountId?: string | undefined;
  telegramPeerId?: string | undefined;
  isTelegramNotification?: boolean | undefined;
  telegramNotificationText?: string | undefined;
  deliveryStatus?: "PENDING" | "SENDING" | "SENT" | "FAILED" | undefined;
};
export type Conversation = {
  id: string;
  conversationId?: string | undefined;
  telegramAccountId?: string | undefined;
  telegramPeerId?: string | undefined;
  fan: string;
  unread: number;
  payer: boolean;
  isNew: boolean;
  inQueue: boolean;
  assignedTo?: string | undefined;
  queueEntryId?: string | undefined;
  isPinned?: boolean | undefined;
  modelId: string;
  model?: ModelProfile | null | undefined;
  spent: number;
  messages: Message[];
  profileUrl?: string | undefined;
  profilePhotoUrl?: string | undefined;
};
/** `global` : visible par toute l'équipe, créé par un manager/admin. `personal` : visible uniquement par son auteur. */
export type Script = {
  id: string;
  title: string;
  text: string;
  ownerId: string;
  scope?: "global" | "personal" | undefined;
};
export type Sale = {
  id: string;
  at: number;
  amount: number;
  label: string;
  agentId: string;
  fan: string;
  fanProfileUrl?: string | undefined;
  mediaId?: string | undefined;
  modelId?: string | undefined;
};
/** Demande de versement crypto : `pending` jusqu'au traitement du lundi, puis `paid`. */
export type Payout = {
  id: string;
  memberId: string;
  at: number;
  amountEur: number;
  amountUsd: number;
  currency: "USDC" | "USDT";
  network: "Solana";
  address: string;
  status: "pending" | "paid" | "failed";
  txHash?: string | undefined;
};
export type Invoice = {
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
  address?: string | undefined;
};
export type PendingMember = {
  id: string;
  name: string;
  login: string;
  active: boolean;
};
export type State = {
  members: Member[];
  pendingMembers: PendingMember[];
  conversations: Conversation[];
  scripts: Script[];
  sales: Sale[];
  media: MediaAsset[];
  models: ModelProfile[];
  payouts: Payout[];
  invoices: Invoice[];
  activeModelId: string;
  userId?: string | undefined;
};
export const emptyState = (): State => ({
  members: [],
  pendingMembers: [],
  conversations: [],
  scripts: [],
  sales: [],
  media: [],
  models: [],
  payouts: [],
  invoices: [],
  activeModelId: "",
});
