import type {
  Conversation,
  MediaAsset,
  Message,
  ModelProfile,
  Sale,
  Script,
  State,
} from "./crm-types";

export const DEMO_ADMIN_ID = "demo-admin";
const LINA = "demo-agent-1";
const MAX = "demo-agent-2";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Construit un message ; `ago` = âge en millisecondes. */
function msg(
  id: string,
  from: Message["from"],
  text: string,
  ago: number,
  extra: Partial<Pick<Message, "price" | "mediaId" | "unlocked">> = {},
): Message {
  return { id, from, text, at: Date.now() - ago, ...extra };
}

const models: ModelProfile[] = [
  {
    id: "model-1",
    name: "Chloé",
    description:
      "Créatrice lifestyle, ton chaleureux et complice. Aime les fans qui prennent le temps de discuter.",
    languages: "Français, Anglais",
    availability: "Lun–Ven, 18h–01h (heure de Paris)",
    notes:
      "Ne jamais promettre d'appel vidéo. Proposer le pack « Nuit d'été » en premier.",
  },
  {
    id: "model-2",
    name: "Maya",
    description:
      "Style sportif et naturel. Humour rapide, réponses courtes, beaucoup d'emojis.",
    languages: "Français",
    availability: "Week-ends, 14h–22h (heure de Paris)",
    notes: "Préfère les contenus en extérieur. Éviter les sujets politiques.",
  },
  {
    id: "model-3",
    name: "Isis",
    description:
      "Univers mystérieux et élégant. Parle peu, mais chaque message compte.",
    languages: "Français, Italien",
    availability: "Tous les jours, 20h–02h (heure de Paris)",
    notes: "Ton posé. Proposer les packs premium après trois échanges.",
  },
];

const media: MediaAsset[] = [
  {
    id: "md-1",
    modelId: "model-1",
    name: "Nuit d'été — 12 photos",
    kind: "image",
    mimeType: "image/jpeg",
    size: 8_400_000,
    createdAt: Date.now() - 30 * DAY,
  },
  {
    id: "md-2",
    modelId: "model-1",
    name: "Exclusive #14",
    kind: "video",
    mimeType: "video/mp4",
    size: 64_000_000,
    createdAt: Date.now() - 20 * DAY,
  },
  {
    id: "md-3",
    modelId: "model-1",
    name: "Teasing plage",
    kind: "image",
    mimeType: "image/jpeg",
    size: 2_100_000,
    createdAt: Date.now() - 9 * DAY,
  },
  {
    id: "md-4",
    modelId: "model-2",
    name: "Séance sport — 6 photos",
    kind: "image",
    mimeType: "image/jpeg",
    size: 5_200_000,
    createdAt: Date.now() - 14 * DAY,
  },
  {
    id: "md-5",
    modelId: "model-2",
    name: "Vlog week-end",
    kind: "video",
    mimeType: "video/mp4",
    size: 48_000_000,
    createdAt: Date.now() - 6 * DAY,
  },
  {
    id: "md-6",
    modelId: "model-3",
    name: "Pack Mystère — 8 photos",
    kind: "image",
    mimeType: "image/jpeg",
    size: 6_800_000,
    createdAt: Date.now() - 25 * DAY,
  },
];

const conversations: Conversation[] = [
  {
    id: "conv-1",
    fan: "Thomas Berger",
    unread: 3,
    payer: true,
    isNew: false,
    inQueue: true,
    assignedTo: DEMO_ADMIN_ID,
    modelId: "model-1",
    spent: 148,
    messages: [
      msg(
        "1",
        "fan",
        "Salut Chloé, j'ai adoré ta dernière série de photos !",
        2 * HOUR + 22 * MIN,
      ),
      msg(
        "2",
        "agent",
        "Merci beaucoup Thomas 💙 Ça me fait vraiment plaisir.",
        2 * HOUR + 18 * MIN,
      ),
      msg(
        "3",
        "agent",
        "Je te montre un petit extrait de la suite ?",
        2 * HOUR + 12 * MIN,
        { price: 60, mediaId: "md-1", unlocked: true },
      ),
      msg("4", "fan", "Tu en prépares d'autres pour cette semaine ?", 24 * MIN),
      msg(
        "5",
        "fan",
        "Je suis prêt à en prendre plusieurs si c'est le cas 😄",
        22 * MIN,
      ),
      msg("6", "fan", "Dis-moi quand c'est dispo !", 20 * MIN),
    ],
  },
  {
    id: "conv-2",
    fan: "Karim Haddad",
    unread: 1,
    payer: false,
    isNew: true,
    inQueue: true,
    assignedTo: DEMO_ADMIN_ID,
    modelId: "model-2",
    spent: 0,
    messages: [
      msg("1", "fan", "Bonjour, je viens de découvrir ton profil.", 55 * MIN),
      msg("2", "fan", "Qu'est-ce que tu proposes en ce moment ?", 52 * MIN),
    ],
  },
  {
    id: "conv-3",
    fan: "Julien Marchand",
    unread: 0,
    payer: true,
    isNew: false,
    inQueue: true,
    assignedTo: DEMO_ADMIN_ID,
    modelId: "model-3",
    spent: 82,
    messages: [
      msg(
        "1",
        "agent",
        "Bonne journée Julien ! Tu as vu mon dernier post ?",
        5 * HOUR,
      ),
      msg("2", "fan", "Oui, magnifique comme toujours.", 4 * HOUR + 10 * MIN),
      msg(
        "3",
        "agent",
        "Un pack rien que pour toi, je ne le propose pas à tout le monde 😉",
        4 * HOUR,
        { price: 82, mediaId: "md-6", unlocked: true },
      ),
      msg(
        "4",
        "fan",
        "Je repasse ce soir pour discuter 😉",
        3 * HOUR + 40 * MIN,
      ),
    ],
  },
  {
    id: "conv-4",
    fan: "Antoine Lefèvre",
    unread: 2,
    payer: true,
    isNew: false,
    inQueue: false,
    modelId: "model-1",
    spent: 215,
    messages: [
      msg("1", "agent", "Ta vidéo personnalisée est prête 🎬", 6 * DAY, {
        price: 120,
        mediaId: "md-2",
        unlocked: true,
      }),
      msg("2", "fan", "Hello ! Tu te souviens de moi ?", 3 * HOUR + 30 * MIN),
      msg(
        "3",
        "fan",
        "J'aimerais une autre vidéo personnalisée, c'est possible ?",
        3 * HOUR + 24 * MIN,
      ),
    ],
  },
  {
    id: "conv-5",
    fan: "Samir Benali",
    unread: 1,
    payer: false,
    isNew: true,
    inQueue: false,
    modelId: "model-2",
    spent: 0,
    messages: [
      msg(
        "1",
        "fan",
        "Salut ! Je peux avoir un aperçu de tes contenus ?",
        20 * HOUR,
      ),
    ],
  },
  {
    id: "conv-6",
    fan: "Nicolas Perrin",
    unread: 0,
    payer: true,
    isNew: false,
    inQueue: false,
    modelId: "model-3",
    spent: 56,
    messages: [
      msg(
        "1",
        "agent",
        "Voici ton pack, j'espère qu'il va te plaire 🥰",
        27 * HOUR,
        { price: 56, mediaId: "md-6", unlocked: true },
      ),
      msg("2", "fan", "Merci pour le pack, il est superbe !", 26 * HOUR),
      msg(
        "3",
        "agent",
        "Avec plaisir Nicolas, content que ça te plaise.",
        25 * HOUR,
      ),
    ],
  },
  {
    id: "conv-7",
    fan: "Hugo Delmas",
    unread: 4,
    payer: true,
    isNew: false,
    inQueue: true,
    assignedTo: LINA,
    modelId: "model-1",
    spent: 310,
    messages: [
      msg("1", "fan", "Je suis dispo ce soir si tu veux discuter.", 30 * HOUR),
      msg(
        "2",
        "fan",
        "J'ai aussi une demande spéciale 👀",
        30 * HOUR - 2 * MIN,
      ),
      msg("3", "fan", "Tu me réponds quand tu peux.", 29 * HOUR),
      msg("4", "fan", "Je ne bouge pas.", 28 * HOUR),
    ],
  },
  {
    id: "conv-8",
    fan: "Mathieu Garnier",
    unread: 0,
    payer: false,
    isNew: true,
    inQueue: false,
    modelId: "model-2",
    spent: 0,
    messages: [
      msg("1", "fan", "Bonsoir, c'est quoi tes horaires de réponse ?", 3 * DAY),
    ],
  },
];

const scripts: Script[] = [
  {
    id: "script-1",
    title: "Accroche chaleureuse",
    text: "Coucou ! Ravie de te lire 💙 Dis-moi, comment s'est passée ta journée ?",
    ownerId: DEMO_ADMIN_ID,
  },
  {
    id: "script-2",
    title: "Relance douce",
    text: "Tu es resté bien silencieux… tout va bien de ton côté ? J'ai une petite surprise pour toi.",
    ownerId: DEMO_ADMIN_ID,
  },
  {
    id: "script-3",
    title: "Proposition de pack",
    text: "J'ai préparé un pack rien que pour toi, je ne le propose pas à tout le monde. Je te l'envoie ?",
    ownerId: DEMO_ADMIN_ID,
  },
  {
    id: "script-4",
    title: "Remerciement achat",
    text: "Merci infiniment, tu es adorable 🥰 J'espère que ça va te plaire !",
    ownerId: DEMO_ADMIN_ID,
  },
];

const sales: Sale[] = [
  {
    id: "sale-1",
    at: Date.now() - 2 * HOUR,
    amount: 60,
    label: "Pack chaud",
    agentId: DEMO_ADMIN_ID,
    fan: "Thomas Berger",
  },
  {
    id: "sale-2",
    at: Date.now() - 4 * HOUR,
    amount: 82,
    label: "Bundle",
    agentId: DEMO_ADMIN_ID,
    fan: "Julien Marchand",
  },
  {
    id: "sale-3",
    at: Date.now() - 26 * HOUR,
    amount: 56,
    label: "Bundle",
    agentId: LINA,
    fan: "Nicolas Perrin",
  },
  {
    id: "sale-4",
    at: Date.now() - 6 * DAY,
    amount: 120,
    label: "Custom 10min",
    agentId: MAX,
    fan: "Antoine Lefèvre",
  },
];

export function buildDemoState(): State {
  return {
    members: [
      {
        id: DEMO_ADMIN_ID,
        name: "Administrateur Démo",
        login: "admin@demo.local",
        role: "admin",
        active: true,
      },
      {
        id: LINA,
        name: "Lina",
        login: "lina@demo.local",
        role: "agent",
        active: true,
      },
      {
        id: MAX,
        name: "Max",
        login: "max@demo.local",
        role: "agent",
        active: true,
      },
    ],
    pendingMembers: [],
    models,
    media,
    conversations,
    scripts,
    sales,
    activeModelId: "model-1",
  };
}

/**
 * Le compte connecté a un vrai identifiant (celui de l'API), pas « demo-admin ».
 * On transfère donc les données de démo de l'admin fictif vers l'utilisateur
 * connecté, pour que sa file et ses scripts ne soient pas vides.
 */
export function adoptDemoOwner(state: State, userId: string): State {
  const swap = (id: string | undefined) => (id === DEMO_ADMIN_ID ? userId : id);
  return {
    ...state,
    members: state.members.map((m) =>
      m.id === DEMO_ADMIN_ID ? { ...m, id: userId } : m,
    ),
    conversations: state.conversations.map((c) => ({
      ...c,
      assignedTo: swap(c.assignedTo),
    })),
    scripts: state.scripts.map((s) => ({
      ...s,
      ownerId: swap(s.ownerId) ?? s.ownerId,
    })),
    sales: state.sales.map((s) => ({
      ...s,
      agentId: swap(s.agentId) ?? s.agentId,
    })),
  };
}
