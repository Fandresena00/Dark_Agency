import type { MediaAsset } from "@/lib/crm-store";
import { FileImage } from "lucide-react";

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
  return (
    <div
      className={`flex min-h-32 items-center justify-center bg-secondary text-muted-foreground ${className}`}
    >
      <FileImage className="h-8 w-8" />
    </div>
  );
}
