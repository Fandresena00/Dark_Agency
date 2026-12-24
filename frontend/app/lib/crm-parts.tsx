import { MediaAssetView } from "@/components/MediaAssetView";
import { getTelegramMessageMedia } from "@/lib/auth";
import type { Conversation, MediaAsset, Message } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import {
  Image as ImageIcon,
  LoaderCircle,
  Lock,
  LockOpen,
  Video,
  Check,
  CircleAlert,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

export const MAX_QUEUE = 20;
export const MAX_PINNED_QUEUE = 5;

/** Teinte stable par nom, volontairement limitée à la famille bleu → violet de la marque. */
function hue(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return 210 + (h % 90);
}

export function Avatar({ name, size = 40, src }: { name: string; size?: number; src?: string }) {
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
      {src ? <img src={src} alt="" className="h-full w-full rounded-full object-cover" /> : name[0]}
    </div>
  );
}

export function StatusBadges({ conversation }: { conversation: Conversation }) {
  const base =
    "rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase ring-1 ring-inset";
  return (
    <>
      {conversation.isNew && (
        <span
          className={cn(base, "bg-sky-400/10 text-sky-300 ring-sky-400/25")}
        >
          Nouveau
        </span>
      )}
      {conversation.payer && (
        <span
          className={cn(
            base,
            "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25",
          )}
        >
          Payeur
        </span>
      )}
    </>
  );
}

export const eur = (n: number) =>
  n.toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  });

/** Texte court d'un message pour les listes (jamais le lien brut). */
export function previewText(message: Message | undefined) {
  if (!message) return "";
  if (message.telegramMediaType === "image") return message.text || "📷 Photo";
  if (message.telegramMediaType === "video") return message.text || "🎬 Vidéo";
  if (message.isTelegramNotification && !message.text)
    return message.telegramNotificationText || "Notification Telegram";
  if (message.link) return `🔒 Contenu payant · ${eur(message.price ?? 0)}`;
  if (message.mediaId)
    return message.text ? `📎 ${message.text}` : "📎 Média envoyé";
  return message.text;
}

/** 14:32 aujourd'hui · « Hier » · « lun. » dans la semaine · « 12 déc. » au-delà. */
export function formatAt(at: number) {
  const now = new Date();
  const d = new Date(at);
  const startOfDay = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days <= 0)
    return d.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  if (days === 1) return "Hier";
  if (days < 7) return d.toLocaleDateString("fr-FR", { weekday: "short" });
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

/** Barre compacte qui reste lisible pour une file de vingt places. */
export function QueueMeter({
  used,
  className,
}: {
  used: number;
  className?: string;
}) {
  return (
    <div
      className={cn("flex items-center gap-2", className)}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={MAX_QUEUE}
      aria-valuenow={used}
      aria-label="Places utilisées dans ma file"
    >
      <div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/10">
        <span
          className={cn(
            "block h-full rounded-full transition-[width] duration-300",
            used >= MAX_QUEUE ? "bg-amber-400" : "bg-primary",
          )}
          style={{ width: `${Math.min(100, (used / MAX_QUEUE) * 100)}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground tabular-nums">
        {used}/{MAX_QUEUE}
      </span>
    </div>
  );
}

/**
 * Gratuit : le média est envoyé tel quel.
 * Payant : seul un lien est envoyé, accompagné d'un aperçu flouté qui mène à la plateforme de paiement.
 */
function MediaBlock({
  message,
  asset,
  onSimulatePay,
}: {
  message: Message;
  asset: MediaAsset;
  onSimulatePay?: ((messageId: string) => void) | undefined;
}) {
  const paid = message.price !== undefined && Boolean(message.link);
  if (!paid)
    return <MediaAssetView asset={asset} className="h-44 w-64 rounded-xl" />;

  const unlocked = Boolean(message.unlocked);
  return (
    <div className="w-64">
      <MediaAssetView
        asset={asset}
        locked={!unlocked}
        className="h-40 rounded-xl"
      />
      <div className="space-y-2 px-1.5 pt-2.5 pb-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-sm font-semibold">
            {eur(message.price ?? 0)}
          </span>
          <span className="flex items-center gap-1 opacity-80">
            {unlocked ? (
              <LockOpen className="h-3 w-3" />
            ) : (
              <Lock className="h-3 w-3" />
            )}
            {unlocked ? "Débloqué" : "Paiement en attente"}
          </span>
        </div>
        <p className="truncate rounded-md bg-black/25 px-2 py-1.5 font-mono text-[11px]">
          {message.link}
        </p>
        {!unlocked && onSimulatePay && (
          <button
            onClick={() => onSimulatePay(message.id)}
            className="w-full rounded-md border border-white/20 py-1 text-[11px] opacity-80 transition-opacity hover:opacity-100"
          >
            Simuler le paiement (démo)
          </button>
        )}
      </div>
    </div>
  );
}

export function MessageThread({
  messages,
  media,
  muted = false,
  onSimulatePay,
}: {
  messages: Message[];
  media: MediaAsset[];
  muted?: boolean;
  onSimulatePay?: (messageId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {messages.map((msg) => {
        const mine = msg.from === "agent";
        const asset = media.find((m) => m.id === msg.mediaId);
        const hasMedia = Boolean(msg.mediaId);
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
                  "rounded-2xl text-sm leading-relaxed",
                  msg.isTelegramNotification
                    ? "bg-transparent px-4 py-1 text-center text-xs text-muted-foreground"
                    : hasMedia
                      ? "p-1.5"
                      : "px-4 py-2.5",
                  !msg.isTelegramNotification && mine
                    ? cn(
                        "rounded-br-md",
                        muted
                          ? "bg-primary/30 text-foreground/80"
                          : "bg-primary text-primary-foreground",
                      )
                    : !msg.isTelegramNotification &&
                        "rounded-bl-md bg-secondary text-secondary-foreground",
                )}
              >
                {hasMedia &&
                  (asset ? (
                    <MediaBlock
                      message={msg}
                      asset={asset}
                      onSimulatePay={onSimulatePay}
                    />
                  ) : (
                    <p className="px-2.5 py-1.5 opacity-70">
                      Média supprimé de la bibliothèque
                    </p>
                  ))}
                {msg.telegramMediaType &&
                  msg.telegramAccountId &&
                  msg.telegramPeerId && <TelegramMedia message={msg} />}
                {!msg.link && msg.text && (
                  <p className={cn(hasMedia && "px-2.5 py-1.5")}>{msg.text}</p>
                )}
                {!msg.text && msg.isTelegramNotification && (
                  <p>{msg.telegramNotificationText}</p>
                )}
              </div>
              <p
                className={cn(
                  "mt-1 px-1 text-[10px] text-muted-foreground",
                  mine && "text-right",
                )}
              >
                {formatAt(msg.at)}
                {mine && msg.deliveryStatus === "SENDING" && <LoaderCircle className="ml-1 inline h-3 w-3 animate-spin" aria-label="Envoi en cours" />}
                {mine && msg.deliveryStatus === "SENT" && <Check className="ml-1 inline h-3 w-3" aria-label="Envoyé" />}
                {mine && msg.deliveryStatus === "FAILED" && <CircleAlert className="ml-1 inline h-3 w-3 text-destructive" aria-label="Échec de l’envoi" />}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TelegramMedia({ message }: { message: Message }) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    void getTelegramMessageMedia(
      message.telegramAccountId!,
      message.telegramPeerId!,
      message.id,
    )
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [message.id, message.telegramAccountId, message.telegramPeerId]);

  if (failed) {
    return (
      <p className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
        {message.telegramMediaType === "video" ? (
          <Video className="h-4 w-4" />
        ) : (
          <ImageIcon className="h-4 w-4" />
        )}
        Média Telegram indisponible
      </p>
    );
  }
  if (!src) {
    return (
      <span
        className="flex h-32 w-48 items-center justify-center rounded-lg bg-background/30"
        role="status"
        aria-label="Chargement du média Telegram"
      >
        <LoaderCircle className="h-5 w-5 animate-spin" />
      </span>
    );
  }
  if (message.telegramMediaType === "video") {
    return (
      <video
        src={src}
        controls
        playsInline
        className="max-h-96 max-w-full rounded-lg"
      />
    );
  }
  return (
    <Image
      src={src}
      alt="Image envoyée sur Telegram"
      width={640}
      height={480}
      unoptimized
      className="max-h-96 max-w-full rounded-lg object-contain"
    />
  );
}
