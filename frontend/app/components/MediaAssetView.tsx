import type { MediaAsset } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { Film, ImageIcon, Lock } from "lucide-react";

/** Teinte stable par média (famille bleu → violet de la marque). */
function hueOf(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return 210 + (h % 90);
}

/**
 * Sans `asset.url`, un visuel de remplacement généré est affiché.
 * `locked` = aperçu flouté + cadenas (contenu payant non débloqué).
 */
export function MediaAssetView({
  asset,
  locked = false,
  controls = true,
  className = "",
}: {
  asset: MediaAsset;
  locked?: boolean;
  controls?: boolean;
  className?: string;
}) {
  const h = hueOf(asset.id);
  const Icon = asset.kind === "video" ? Film : ImageIcon;

  return (
    <div
      className={cn(
        "relative min-h-32 overflow-hidden bg-secondary",
        className,
      )}
    >
      <div className={cn("absolute inset-0", locked && "scale-125 blur-xl")}>
        {asset.url ? (
          asset.kind === "video" ? (
            <video
              src={asset.url}
              controls={controls && !locked}
              muted
              playsInline
              className="h-full w-full object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={asset.url}
              alt={asset.name}
              className="h-full w-full object-cover"
            />
          )
        ) : (
          <div
            className="h-full w-full"
            style={{
              background: [
                `radial-gradient(circle at 25% 20%, oklch(0.62 0.16 ${h} / 0.9), transparent 55%)`,
                `radial-gradient(circle at 80% 85%, oklch(0.45 0.14 ${h + 40} / 0.9), transparent 60%)`,
                `linear-gradient(160deg, oklch(0.28 0.07 ${h}), oklch(0.16 0.04 ${h + 20}))`,
              ].join(", "),
            }}
          />
        )}
      </div>

      {locked ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black/25">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm">
            <Lock className="h-4 w-4 text-white" />
          </span>
        </div>
      ) : (
        !asset.url && (
          <div className="absolute inset-0 flex items-center justify-center text-white/55">
            <Icon className="h-8 w-8" />
          </div>
        )
      )}
    </div>
  );
}
