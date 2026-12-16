import type { Conversation, MediaAsset, Message } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { Film, ImageIcon, Lock, LockOpen } from "lucide-react";
import style from "styled-jsx/style";

export const MAX_QUEUE = 5;

/** Teinte stable par nom, volontairement limitée à la famille bleu → violet de la marque. */
function hue(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return 210 + (h % 90);
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const h = hue(name);
  return (
    <div
      className="font-display flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(145deg, oklch(0.34 0.1 ${h}), oklch(0.24 0.07 ${h}))`,
        color: `oklch(0.88 0.09 ${h})`,
        fontSize: size * 0.36,
        boxShadow: `inset 0 0 0 1px oklch(0.5 0.1 ${h} / 0.45)`,
      }}
    >
      {name[0]}
    </div>
  );
}

export function StatusBadges({ conversation }: { conversation: Conversation }) {
  const base =
    "rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase ring-1 ring-inset";
  return (
    <>
      {conversation.isNew && (
        <span className={cn(base, "bg-sky-400/10 text-sky-300 ring-sky-400/25")}>Nouveau</span>
      )}
      {conversation.payer && (
        <span className={cn(base, "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25")}>
          Payeur
        </span>
      )}
    </>
  );
}

export const eur = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });

/** 14:32 aujourd'hui · « Hier » · « lun. » dans la semaine · « 12 déc. » au-delà. */
export function formatAt(at: number) {
  const now = new Date();
  const d = new Date(at);
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days <= 0) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (days === 1) return "Hier";
  if (days < 7) return d.toLocaleDateString("fr-FR", { weekday: "short" });
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

/** Cinq segments = cinq places. Lisible d'un coup d'œil. */
export function QueueMeter({ used, className }: { used: number; className?: string }) {
  return (
    <div
      className={cn("flex items-center gap-2", className)}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={MAX_QUEUE}
      aria-valuenow={used}
      aria-label="Places utilisées dans ma file"
    >
      <div className="flex gap-1">
        {Array.from({ length: MAX_QUEUE }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-1.5 w-5 rounded-full transition-colors duration-300",
              i < used ? (used >= MAX_QUEUE ? "bg-amber-400" : "bg-primary") : "bg-white/10",
            )}
          />
        ))}
      </div>
      <span className="text-xs text-muted-foreground tabular-nums">
        {used}/{MAX_QUEUE}
      </span>
    </div>
  );
}

function MediaCard({ message, asset }: { message: Message; asset?: MediaAsset }) {
  const Icon = asset?.kind === "video" ? Film : ImageIcon;
  const paid = Boolean(message.unlocked);
  return (
    <div className="mb-2 flex items-center gap-3 rounded-xl bg-black/20 p-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-black/25">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{asset?.name ?? "Média"}</p>
        <p className="flex items-center gap-1 text-[11px] opacity-75">
          {paid ? <LockOpen className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
          {message.price !== undefined && eur(message.price)} · {paid ? "Débloqué" : "En attente"}
        </p>
      </div>
    </div>
  );
}

export function MessageThread({
  messages,
  media,
  muted = false,
}: {
  messages: Message[];
  media: MediaAsset[];
  muted?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {messages.map((msg) => {
        const mine = msg.from === "agent";
        const asset = media.find((m) => m.id === msg.mediaId);
        return (
          <div
            key={msg.id}
            className={cn(
              "flex animate-in fade-in slide-in-from-bottom-1 duration-300",
              mine ? "justify-end" : "justify-start",
            )}
          >
            <div className="max-w-[78%]">
              <div
                className={cn(
                  "rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                  mine
                    ? cn(
                        "rounded-br-md",
                        muted ? "bg-primary/30 text-foreground/80" : "bg-primary text-primary-foreground",
                      )
                    : "rounded-bl-md bg-secondary text-secondary-foreground",
                )}
              >
                {msg.mediaId && <MediaCard message={msg} asset={asset} />}
                {msg.text}
              </div>
              <p className={cn("mt-1 px-1 text-[10px] text-muted-foreground", mine && "text-right")}>
                {formatAt(msg.at)}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}