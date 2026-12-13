"use client";

import { MediaAssetView } from "@/components/MediaAssetView";
import { PageHead } from "@/components/PageHead";
import { useCrm } from "@/lib/crm-store";

export default function MediasPage() {
  const { media, models } = useCrm();
  return (
    <div>
      <PageHead title="Médias" sub="Bibliothèque des contenus" />
      <div className="grid gap-4 p-8 sm:grid-cols-2 lg:grid-cols-3">
        {media.map((asset) => (
          <article
            key={asset.id}
            className="overflow-hidden rounded-xl border bg-card"
          >
            <MediaAssetView asset={asset} />
            <div className="p-3">
              <p className="font-medium">{asset.name}</p>
              <p className="text-xs text-muted-foreground">
                {models.find((model) => model.id === asset.modelId)?.name ??
                  "Sans modèle"}
              </p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
