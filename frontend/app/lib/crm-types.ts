export type Role = "admin" | "agent";
export type Member = {
  id: string;
  name: string;
  login: string;
  role: Role;
  active: boolean;
  removed?: boolean;
};
export type ModelProfile = {
  id: string;
  name: string;
  description?: string | undefined;
  languages?: string | undefined;
  availability?: string | undefined;
  notes?: string | undefined;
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
};
export type Conversation = {
  id: string;
  fan: string;
  unread: number;
  payer: boolean;
  isNew: boolean;
  inQueue: boolean;
  assignedTo?: string | undefined;
  modelId: string;
  spent: number;
  messages: Message[];
  telegramAccountId?: string | undefined;
  telegramPeerId?: string | undefined;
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
  activeModelId: "",
});
