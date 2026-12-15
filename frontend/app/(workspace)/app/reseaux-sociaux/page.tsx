"use client";

import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import { useCrm } from "@/lib/crm-store";
import {
  Camera,
  Check,
  Clock3,
  Globe,
  Link2,
  MessageCircle,
  Music2,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { useState } from "react";

type SocialChannel = "Instagram" | "Facebook" | "TikTok" | "WhatsApp";
type Provider = {
  name: SocialChannel;
  handle: string;
  connected: boolean;
  lastSync: string;
  color: string;
};
type InboxMessage = {
  id: string;
  channel: SocialChannel;
  sender: string;
  handle: string;
  message: string;
  time: string;
  unread: boolean;
};

const INITIAL_PROVIDERS: Provider[] = [
  {
    name: "Instagram",
    handle: "@darkagency.official",
    connected: true,
    lastSync: "il y a 2 min",
    color: "bg-fuchsia-500/10 text-fuchsia-600",
  },
  {
    name: "Facebook",
    handle: "Dark Agency Studio",
    connected: true,
    lastSync: "il y a 5 min",
    color: "bg-blue-500/10 text-blue-600",
  },
  {
    name: "TikTok",
    handle: "@darkagency",
    connected: false,
    lastSync: "Jamais synchronisé",
    color: "bg-foreground/5 text-foreground",
  },
  {
    name: "WhatsApp",
    handle: "Compte professionnel",
    connected: false,
    lastSync: "Jamais synchronisé",
    color: "bg-emerald-500/10 text-emerald-600",
  },
];

const INITIAL_MESSAGES: InboxMessage[] = [
  {
    id: "msg-ig-1",
    channel: "Instagram",
    sender: "Camille R.",
    handle: "@camille.r",
    message: "Bonjour, est-ce que vous avez un créneau cette semaine ?",
    time: "10:42",
    unread: true,
  },
  {
    id: "msg-fb-1",
    channel: "Facebook",
    sender: "Léa Martin",
    handle: "Messenger",
    message: "Merci pour les informations, je reviens vers vous !",
    time: "10:18",
    unread: true,
  },
  {
    id: "msg-ig-2",
    channel: "Instagram",
    sender: "Noah D.",
    handle: "@noah.daily",
    message: "J’ai envoyé le brief en message privé.",
    time: "09:56",
    unread: false,
  },
  {
    id: "msg-fb-2",
    channel: "Facebook",
    sender: "Alex P.",
    handle: "Messenger",
    message: "Vous pouvez m’en dire plus sur vos offres ?",
    time: "Hier",
    unread: false,
  },
];

const PLATFORM_ICONS = {
  Instagram: Camera,
  Facebook: Globe,
  TikTok: Music2,
  WhatsApp: MessageCircle,
};

export default function ReseauxSociauxPage() {
  const { authRole, authLoading } = useCrm();
  const [providers, setProviders] = useState(INITIAL_PROVIDERS);
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [filter, setFilter] = useState<"Tous" | SocialChannel>("Tous");
  const [notice, setNotice] = useState("");
  const [syncing, setSyncing] = useState(false);

  if (authLoading) return null;
  if (authRole !== "ADMIN" && authRole !== "SUPER_ADMIN") {
    return (
      <p className="p-8 text-muted-foreground">Réservé aux administrateurs.</p>
    );
  }

  const connectedCount = providers.filter(
    (provider) => provider.connected,
  ).length;
  const unreadCount = messages.filter((message) => message.unread).length;
  const filteredMessages = messages.filter(
    (message) =>
      (filter === "Tous" || message.channel === filter) &&
      providers.some(
        (provider) => provider.name === message.channel && provider.connected,
      ),
  );

  function toggleProvider(name: SocialChannel) {
    setNotice("");
    setProviders((current) =>
      current.map((provider) => {
        if (provider.name !== name) return provider;
        const connected = !provider.connected;
        return {
          ...provider,
          connected,
          lastSync: connected ? "À synchroniser" : "Déconnecté",
        };
      }),
    );
    setNotice(
      `${name} : connexion simulée mise à jour. Aucun compte externe n’a été contacté.`,
    );
  }

  function synchronize() {
    setSyncing(true);
    setNotice("Synchronisation de démonstration terminée.");
    setProviders((current) =>
      current.map((provider) =>
        provider.connected
          ? { ...provider, lastSync: "à l’instant" }
          : provider,
      ),
    );
    window.setTimeout(() => setSyncing(false), 500);
  }

  function markRead(id: string) {
    setMessages((current) =>
      current.map((message) =>
        message.id === id ? { ...message, unread: false } : message,
      ),
    );
  }

  return (
    <div>
      <PageHead
        title="Réseaux sociaux"
        sub="Connexions et boîte de réception centralisée"
      >
        <span className="rounded border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-primary">
          Mode démo
        </span>
      </PageHead>

      <div className="space-y-8 p-6 md:p-8">
        {notice && (
          <p
            className="border-l-2 border-primary px-4 py-2.5 text-sm"
            role="status"
          >
            {notice}
          </p>
        )}

        <section
          aria-label="État des connexions"
          className="flex flex-wrap gap-x-10 gap-y-4 border-b pb-6"
        >
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Réseaux connectés
            </p>
            <p className="mt-1 font-display text-2xl font-bold">
              {connectedCount}
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                / {providers.length}
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Messages non lus
            </p>
            <p className="mt-1 font-display text-2xl font-bold">
              {unreadCount}
            </p>
          </div>
          <div className="ml-auto flex items-center">
            <Button
              type="button"
              variant="outline"
              onClick={synchronize}
              disabled={syncing || connectedCount === 0}
            >
              <RefreshCw
                className={`mr-2 h-4 w-4 ${syncing ? "animate-spin" : ""}`}
              />
              {syncing ? "Synchronisation…" : "Synchroniser"}
            </Button>
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide">
                Comptes sociaux
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Les connexions et statuts affichés sont fictifs.
              </p>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {providers.map((provider) => {
              const Icon = PLATFORM_ICONS[provider.name];
              return (
                <article
                  key={provider.name}
                  className="flex min-w-0 items-center gap-4 border-b py-4 md:border md:px-4"
                >
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${provider.color}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">{provider.name}</h3>
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${provider.connected ? "bg-emerald-500" : "bg-muted-foreground/40"}`}
                      />
                      <span className="text-xs text-muted-foreground">
                        {provider.connected ? "Connecté" : "Non connecté"}
                      </span>
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {provider.handle}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock3 className="h-3 w-3" /> {provider.lastSync}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={provider.connected ? "outline" : "default"}
                    onClick={() => toggleProvider(provider.name)}
                  >
                    {provider.connected ? (
                      <>
                        <Unplug className="mr-2 h-4 w-4" /> Déconnecter
                      </>
                    ) : (
                      <>
                        <Link2 className="mr-2 h-4 w-4" /> Connecter
                      </>
                    )}
                  </Button>
                </article>
              );
            })}
          </div>
        </section>

        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4 border-b pb-4">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide">
                Boîte de réception
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Aperçu de messages fictifs provenant des comptes connectés.
              </p>
            </div>
            <div
              className="flex flex-wrap gap-1"
              role="group"
              aria-label="Filtrer par réseau"
            >
              {(
                ["Tous", "Instagram", "Facebook", "TikTok", "WhatsApp"] as const
              ).map((channel) => (
                <Button
                  key={channel}
                  type="button"
                  size="sm"
                  variant={filter === channel ? "secondary" : "ghost"}
                  onClick={() => setFilter(channel)}
                >
                  {channel}
                </Button>
              ))}
            </div>
          </div>

          <div className="divide-y">
            {filteredMessages.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Aucun message pour ce filtre ou réseau non connecté.
              </p>
            ) : (
              filteredMessages.map((message) => {
                const Icon = PLATFORM_ICONS[message.channel];
                return (
                  <article
                    key={message.id}
                    className="flex items-start gap-3 py-4"
                  >
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${INITIAL_PROVIDERS.find((provider) => provider.name === message.channel)?.color}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h3 className="text-sm font-semibold">
                          {message.sender}
                        </h3>
                        <span className="text-xs text-muted-foreground">
                          {message.handle} · {message.channel}
                        </span>
                        {message.unread && (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-primary"
                            aria-label="Non lu"
                          />
                        )}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {message.message}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <time className="text-xs text-muted-foreground">
                        {message.time}
                      </time>
                      {message.unread && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Marquer le message de ${message.sender} comme lu`}
                          onClick={() => markRead(message.id)}
                        >
                          <Check className="mr-1 h-3.5 w-3.5" /> Lu
                        </Button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
