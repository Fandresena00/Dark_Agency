"use client";

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { type Member, type State } from "./crm-types";

export type {
  Conversation,
  MediaAsset,
  Member,
  Message,
  ModelProfile,
  Role,
  Sale,
  Script,
  State,
} from "./crm-types";

export const PACKS = [
  { price: 5, label: "Photo" },
  { price: 8, label: "Teasing" },
  { price: 20, label: "Vidéo 3min" },
  { price: 25, label: "Pack chaud" },
  { price: 40, label: "Bundle" },
  { price: 60, label: "Custom 10min" },
  { price: 120, label: "VIP mois" },
  { price: 250, label: "Call privé" },
];

const DEMO_ADMIN_ID = "demo-admin";

const DEMO_STATE: State = {
  members: [
    {
      id: DEMO_ADMIN_ID,
      name: "Administrateur Démo",
      login: "admin@demo.local",
      role: "admin",
      active: true,
    },
    {
      id: "demo-agent-1",
      name: "Lina",
      login: "lina@demo.local",
      role: "agent",
      active: true,
    },
    {
      id: "demo-agent-2",
      name: "Max",
      login: "max@demo.local",
      role: "agent",
      active: true,
    },
  ],
  pendingMembers: [],
  models: [
    {
      id: "model-1",
      name: "Chloé",
      description: "Modèle démo",
      languages: "FR / EN",
      availability: "Disponible",
    },
    {
      id: "model-2",
      name: "Maya",
      description: "Modèle démo",
      languages: "FR",
      availability: "Disponible",
    },
  ],
  media: [],
  conversations: [
    {
      id: "conv-1",
      fan: "Alex",
      unread: 2,
      payer: true,
      isNew: true,
      inQueue: true,
      assignedTo: DEMO_ADMIN_ID,
      modelId: "model-1",
      spent: 85,
      messages: [
        {
          id: "msg-1",
          from: "fan",
          text: "Bonjour, j'aimerais voir plus de contenu.",
          at: Date.now(),
        },
      ],
    },
    {
      id: "conv-2",
      fan: "Sophie",
      unread: 0,
      payer: false,
      isNew: false,
      inQueue: false,
      modelId: "model-2",
      spent: 20,
      messages: [
        { id: "msg-2", from: "agent", text: "Bienvenue !", at: Date.now() },
      ],
    },
  ],
  scripts: [
    {
      id: "script-1",
      title: "Accueil",
      text: "Bonjour ! Merci pour ton message.",
      ownerId: DEMO_ADMIN_ID,
    },
  ],
  sales: [
    {
      id: "sale-1",
      at: Date.now() - 86400000,
      amount: 120,
      label: "Pack chaud",
      agentId: DEMO_ADMIN_ID,
      fan: "Alex",
    },
    {
      id: "sale-2",
      at: Date.now() - 172800000,
      amount: 60,
      label: "Custom 10min",
      agentId: "demo-agent-1",
      fan: "Julie",
    },
  ],
  activeModelId: "model-1",
};

type Ctx = State & {
  me?: Member;
  userId?: string;
  set: (fn: (s: State) => State) => void;
  hydrated: boolean;
  saving: boolean;
  error: string;
  refresh: () => Promise<void>;
};

const C = createContext<Ctx | null>(null);

export function CrmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(DEMO_STATE);
  const stateRef = useRef(state);
  const [hydrated] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const refresh = async () => setState({ ...stateRef.current });

  const set = (fn: (current: State) => State) => {
    try {
      const next = fn(stateRef.current);
      stateRef.current = { ...next, userId: DEMO_ADMIN_ID };
      setState(stateRef.current);
      setSaving(true);
      window.setTimeout(() => setSaving(false), 350);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Les données sont invalides.",
      );
    }
  };

  const me = state.members.find(
    (member) => member.id === DEMO_ADMIN_ID && member.active && !member.removed,
  );

  return (
    <C.Provider
      value={{
        ...state,
        me,
        userId: DEMO_ADMIN_ID,
        set,
        hydrated,
        saving,
        error,
        refresh,
      }}
    >
      {children}
    </C.Provider>
  );
}

export function useCrm() {
  const context = useContext(C);
  if (!context) throw new Error("CrmProvider missing");
  return context;
}

export const uid = () => crypto.randomUUID();
export const EMOJIS =
  "🔥😘😈💦😍🥵❤️🙈😀😂😊😉🥰😋😜😏🥺😩😭💋👄💙💜🖤💯🍑💕🤩".match(
    /\p{Extended_Pictographic}\uFE0F?/gu,
  ) ?? [];
