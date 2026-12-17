import type {
  Conversation,
  MediaAsset,
  Member,
  Message,
  ModelProfile,
  Payout,
  Sale,
  Script,
  State,
} from "./crm-types";
import { PAYOUT_CONFIG, toUsd } from "./payout-config";
import { computeWallets } from "./wallet";

export const DEMO_ADMIN_ID = "demo-admin";
const LINA = "demo-agent-1";
const MAX = "demo-agent-2";
const SARAH = "demo-agent-3";
const YANIS = "demo-agent-4";
const NOE = "demo-va-1";
const CAMILLE = "demo-manager-1";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LINK = (id: string) => `https://pay.dark-agency.app/m/${id}`;

function msg(
  id: string,
  from: Message["from"],
  text: string,
  ago: number,
  extra: Partial<Pick<Message, "price" | "mediaId" | "unlocked" | "link">> = {},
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

const asset = (
  id: string,
  modelId: string,
  name: string,
  kind: MediaAsset["kind"],
  size: number,
  daysAgo: number,
): MediaAsset => ({
  id,
  modelId,
  name,
  kind,
  mimeType: kind === "video" ? "video/mp4" : "image/jpeg",
  size,
  createdAt: Date.now() - daysAgo * DAY,
});

const media: MediaAsset[] = [
  asset("md-1", "model-1", "Nuit d'été — 12 photos", "image", 8_400_000, 30),
  asset("md-2", "model-1", "Exclusive #14", "video", 64_000_000, 20),
  asset("md-3", "model-1", "Teasing plage", "image", 2_100_000, 9),
  asset("md-4", "model-1", "Coulisses shooting", "video", 38_000_000, 4),
  asset("md-5", "model-1", "Portrait studio", "image", 3_300_000, 2),
  asset("md-6", "model-2", "Séance sport — 6 photos", "image", 5_200_000, 14),
  asset("md-7", "model-2", "Vlog week-end", "video", 48_000_000, 6),
  asset("md-8", "model-2", "Running au lever du jour", "video", 55_000_000, 3),
  asset("md-9", "model-2", "Teasing yoga", "image", 1_900_000, 1),
  asset("md-10", "model-3", "Pack Mystère — 8 photos", "image", 6_800_000, 25),
  asset("md-11", "model-3", "Ombres & lumière", "video", 71_000_000, 11),
  asset("md-12", "model-3", "Masque noir", "image", 2_700_000, 5),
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
        "Un petit aperçu rien que pour toi 😉",
        2 * HOUR + 15 * MIN,
        { mediaId: "md-3" },
      ),
      msg("4", "agent", LINK("nuit-ete-a1"), 2 * HOUR + 12 * MIN, {
        price: 60,
        mediaId: "md-1",
        unlocked: true,
        link: LINK("nuit-ete-a1"),
      }),
      msg("5", "fan", "Tu en prépares d'autres pour cette semaine ?", 24 * MIN),
      msg(
        "6",
        "fan",
        "Je suis prêt à en prendre plusieurs si c'est le cas 😄",
        22 * MIN,
      ),
      msg("7", "fan", "Dis-moi quand c'est dispo !", 20 * MIN),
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
      msg("3", "agent", LINK("mystere-b2"), 4 * HOUR, {
        price: 82,
        mediaId: "md-10",
        unlocked: true,
        link: LINK("mystere-b2"),
      }),
      msg("4", "agent", LINK("ombres-c3"), 3 * HOUR + 50 * MIN, {
        price: 45,
        mediaId: "md-11",
        unlocked: false,
        link: LINK("ombres-c3"),
      }),
      msg(
        "5",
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
      msg("1", "agent", LINK("exclu-14"), 6 * DAY, {
        price: 120,
        mediaId: "md-2",
        unlocked: true,
        link: LINK("exclu-14"),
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
      msg("1", "agent", LINK("mystere-d4"), 27 * HOUR, {
        price: 56,
        mediaId: "md-10",
        unlocked: true,
        link: LINK("mystere-d4"),
      }),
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
    scope: "global",
    ownerId: DEMO_ADMIN_ID,
    title: "Accroche chaleureuse",
    text: "Coucou ! Ravie de te lire 💙 Dis-moi, comment s'est passée ta journée ?",
  },
  {
    id: "script-2",
    scope: "global",
    ownerId: DEMO_ADMIN_ID,
    title: "Relance douce",
    text: "Tu es resté bien silencieux… tout va bien de ton côté ? J'ai une petite surprise pour toi.",
  },
  {
    id: "script-3",
    scope: "global",
    ownerId: DEMO_ADMIN_ID,
    title: "Proposition de pack",
    text: "J'ai préparé un pack rien que pour toi, je ne le propose pas à tout le monde. Je te l'envoie ?",
  },
  {
    id: "script-4",
    scope: "global",
    ownerId: DEMO_ADMIN_ID,
    title: "Remerciement achat",
    text: "Merci infiniment, tu es adorable 🥰 J'espère que ça va te plaire !",
  },
  {
    id: "script-5",
    scope: "global",
    ownerId: DEMO_ADMIN_ID,
    title: "Clôture de conversation",
    text: "Je dois te laisser, mais je pense à toi. Reviens vite me raconter la suite 💙",
  },
  {
    id: "script-6",
    scope: "personal",
    ownerId: DEMO_ADMIN_ID,
    title: "Mon intro nouveaux fans",
    text: "Bienvenue ! Je suis là pour te faire passer un bon moment. Qu'est-ce qui t'a donné envie de m'écrire ?",
  },
  {
    id: "script-7",
    scope: "personal",
    ownerId: LINA,
    title: "Lina — relance 24h",
    text: "Hey, tu m'as manqué hier 🙈 Tu reviens me voir ?",
  },
];

const FANS = [
  "Thomas Berger",
  "Karim Haddad",
  "Julien Marchand",
  "Antoine Lefèvre",
  "Samir Benali",
  "Nicolas Perrin",
  "Hugo Delmas",
  "Mathieu Garnier",
  "Léo Martin",
  "Eliott Roux",
  "Paul Girard",
  "Adam Chevalier",
];
const slug = (n: string) =>
  n
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, ".");
export const fanProfileUrl = (name: string) =>
  `https://fans.example/@${slug(name)}`;

/** ~1 an de ventes, générées avec une graine fixe : mêmes données à chaque rechargement. */
function genSales(): Sale[] {
  let seed = 20261216;
  const rnd = () =>
    (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const pick = <T>(items: readonly { v: T; w: number }[]) => {
    let r = rnd() * items.reduce((s, i) => s + i.w, 0);
    for (const i of items) if ((r -= i.w) <= 0) return i.v;
    return items[0]!.v;
  };
  const agents = [
    { v: LINA, w: 1.3 },
    { v: MAX, w: 1 },
    { v: SARAH, w: 0.8 },
    { v: YANIS, w: 0.55 },
    { v: NOE, w: 0.45 },
  ];
  const packs: { v: readonly [number, string]; w: number }[] = [
    { v: [5, "Photo"] as const, w: 30 },
    { v: [8, "Teasing"] as const, w: 20 },
    { v: [20, "Vidéo 3min"] as const, w: 15 },
    { v: [25, "Pack chaud"] as const, w: 12 },
    { v: [40, "Bundle"] as const, w: 9 },
    { v: [60, "Custom 10min"] as const, w: 7 },
    { v: [120, "VIP mois"] as const, w: 5 },
    { v: [250, "Call privé"] as const, w: 2 },
  ];
  const now = Date.now();
  const startToday = new Date(new Date(now).setHours(0, 0, 0, 0)).getTime();
  const out: Sale[] = [];
  let n = 0;
  for (let day = 0; day < 365; day++) {
    const count =
      day < 7
        ? 7 + Math.floor(rnd() * 6)
        : day < 60
          ? 4 + Math.floor(rnd() * 5)
          : 2 + Math.floor(rnd() * 4);
    for (let i = 0; i < count; i++) {
      const at =
        day === 0
          ? startToday + rnd() * Math.max(MIN, now - startToday - MIN)
          : startToday - day * DAY + rnd() * DAY;
      const [amount, label] = pick(packs);
      const fan = FANS[Math.floor(rnd() * FANS.length)]!;
      const asset = media[Math.floor(rnd() * media.length)]!;
      out.push({
        id: `sale-${n++}`,
        at: Math.floor(at),
        amount,
        label,
        agentId: pick(agents),
        fan,
        fanProfileUrl: fanProfileUrl(fan),
        mediaId: asset.id,
        modelId: asset.modelId,
      });
    }
  }
  return out;
}

const members: Member[] = [
  {
    id: DEMO_ADMIN_ID,
    name: "Administrateur Démo",
    login: "admin@demo.local",
    role: "admin",
    active: true,
    accountRole: "ADMIN",
  },
  {
    id: CAMILLE,
    name: "Camille",
    login: "camille@demo.local",
    role: "admin",
    active: true,
    accountRole: "MANAGER",
    walletAddress: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
    walletCurrency: "USDC",
  },
  {
    id: LINA,
    name: "Lina",
    login: "lina@demo.local",
    role: "agent",
    active: true,
    accountRole: "CHATTEUR",
    walletAddress: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
    walletCurrency: "USDC",
  },
  {
    id: MAX,
    name: "Max",
    login: "max@demo.local",
    role: "agent",
    active: true,
    accountRole: "CHATTEUR",
    walletAddress: "HN7cABqLq46Es1jh92dQQisAq662SmxELLLsHHe4YWrH",
    walletCurrency: "USDT",
  },
  {
    id: SARAH,
    name: "Sarah",
    login: "sarah@demo.local",
    role: "agent",
    active: true,
    accountRole: "CHATTEUR",
    walletAddress: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    walletCurrency: "USDC",
  },
  {
    id: YANIS,
    name: "Yanis",
    login: "yanis@demo.local",
    role: "agent",
    active: true,
    accountRole: "CHATTEUR",
    walletAddress: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    walletCurrency: "USDT",
  },
  {
    id: NOE,
    name: "Noé",
    login: "noe@demo.local",
    role: "agent",
    active: true,
    accountRole: "VIRTUAL_ASSISTANT",
    walletAddress: "So11111111111111111111111111111111111111112",
    walletCurrency: "USDC",
  },
];

/** Historique de versements cohérent avec les gains : les semaines anciennes sont déjà retirées. */
function genPayouts(all: Member[], sales: Sale[]): Payout[] {
  let seed = 7;
  const rnd = () =>
    (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const hash = () =>
    Array.from(
      { length: 88 },
      () => alphabet[Math.floor(rnd() * alphabet.length)],
    ).join("");
  const now = Date.now();
  const out: Payout[] = [];
  let n = 0;
  for (const w of computeWallets(all, sales, [], now)) {
    for (const row of [...w.weeks].reverse()) {
      if (row.status === "current" || row.dueAt > now - 7 * DAY) continue; // dernière semaine libérée : encore disponible
      const usd = toUsd(row.salary);
      if (usd < PAYOUT_CONFIG.minWithdrawalUsd) continue;
      const pending = w.member.id === MAX && row.dueAt > now - 14 * DAY;
      if (row.dueAt > now - 14 * DAY && !pending) continue;
      out.push({
        id: `payout-${n++}`,
        memberId: w.member.id,
        at: row.dueAt + 3 * HOUR,
        amountEur: row.salary,
        amountUsd: usd,
        currency: w.member.walletCurrency ?? "USDC",
        network: "Solana",
        address: w.member.walletAddress ?? "",
        status: pending ? "pending" : "paid",
        ...(pending ? {} : { txHash: hash() }),
      });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

export function buildDemoState(): State {
  const sales = genSales();
  return {
    members,
    pendingMembers: [],
    models,
    media,
    conversations: conversations.map((c) => ({
      ...c,
      profileUrl: fanProfileUrl(c.fan),
    })),
    scripts,
    sales,
    payouts: genPayouts(members, sales),
    invoices: [],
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
