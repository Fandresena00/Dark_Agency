"use client";

import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import { useCrm } from "@/lib/crm-store";
import Link from "next/link";
import { useState } from "react";

export default function DiscussionsClient() {
  const { conversations, me, set } = useCrm();
  const [selected, setSelected] = useState<string>();
  const conversation = conversations.find((item) => item.id === selected);

  const addToQueue = (id: string) => {
    if (!me) return;
    set((state) => ({
      ...state,
      conversations: state.conversations.map((item) =>
        item.id === id ? { ...item, inQueue: true, assignedTo: me.id } : item,
      ),
    }));
  };

  return (
    <div className="flex h-full flex-col">
      <PageHead title="Discussions" sub="Conversations enregistrées">
        <Link
          href="/app/file"
          className="rounded-lg border border-primary/50 px-4 py-2 text-sm text-primary"
        >
          Ma file
        </Link>
      </PageHead>
      <div className="flex min-h-0 flex-1">
        <div className="w-96 shrink-0 overflow-auto border-r">
          {!conversations.length && (
            <p className="p-4 text-sm text-muted-foreground">
              Aucune conversation enregistrée.
            </p>
          )}
          {conversations.map((item) => (
            <button
              key={item.id}
              onClick={() => setSelected(item.id)}
              className={`flex w-full items-center gap-3 border-b px-4 py-3 text-left hover:bg-accent/40 ${selected === item.id ? "bg-accent/60" : ""}`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 font-bold text-primary">
                {item.fan[0]}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{item.fan}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {item.messages.at(-1)?.text}
                </p>
              </div>
              {item.unread > 0 && (
                <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">
                  {item.unread}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="flex flex-1 items-center justify-center p-8">
          {conversation ? (
            <div className="w-full max-w-lg rounded-2xl border bg-card p-6">
              <h2 className="text-lg font-semibold">{conversation.fan}</h2>
              <p className="mb-4 text-sm text-muted-foreground">
                {conversation.messages.length} messages · dépensé{" "}
                {conversation.spent}€
              </p>
              {conversation.inQueue ? (
                <p className="text-sm text-primary">Déjà dans une file</p>
              ) : (
                <Button
                  className="mt-4 w-full"
                  onClick={() => addToQueue(conversation.id)}
                >
                  Ajouter à ma file
                </Button>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground">Choisis une conversation</p>
          )}
        </div>
      </div>
    </div>
  );
}
