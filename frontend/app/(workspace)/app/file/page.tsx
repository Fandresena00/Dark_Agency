"use client";

import { PageHead } from "@/components/PageHead";
import { useCrm } from "@/lib/crm-store";
import Link from "next/link";

export default function FilePage() {
  const { conversations, me } = useCrm();
  const queue = conversations.filter(
    (conversation) =>
      conversation.inQueue && conversation.assignedTo === me?.id,
  );
  return (
    <div>
      <PageHead title="Ma file" sub="Conversations actuellement assignées">
        <Link
          href="/app/discussions"
          className="rounded-lg border border-primary/50 px-4 py-2 text-sm text-primary"
        >
          Ajouter une conversation
        </Link>
      </PageHead>
      <div className="grid gap-4 p-8">
        {queue.map((conversation) => (
          <article
            key={conversation.id}
            className="rounded-xl border bg-card p-5"
          >
            <p className="font-semibold">{conversation.fan}</p>
            <p className="text-sm text-muted-foreground">
              {conversation.messages.at(-1)?.text ?? "Aucun message"}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}
