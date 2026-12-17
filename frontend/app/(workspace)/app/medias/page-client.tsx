"use client";

import { MediaAssetView } from "@/components/MediaAssetView";
import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import {
  createCreatorModel,
  deleteWorkspaceMedia,
  uploadWorkspaceMedia,
  type CreatorModelInput,
} from "@/lib/auth";
import { Avatar } from "@/lib/crm-parts";
import { useCrm, type MediaAsset } from "@/lib/crm-store";
import { formatSize } from "@/lib/media";
import { cn } from "@/lib/utils";
import { Film, ImageIcon, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { useState, type FormEvent } from "react";

type Kind = "all" | "image" | "video";

const field =
  "h-10 w-full rounded-lg border bg-card px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60";

export default function MediasPage() {
  const { media, models, me, set } = useCrm();
  const isAdmin = me?.role === "admin";

  const [modelId, setModelId] = useState<string>("all");
  const [kind, setKind] = useState<Kind>("all");
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState<"upload" | "model" | null>(null);
  const [uploadModel, setUploadModel] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    languages: "",
    availability: "",
    notes: "",
  });

  const countOf = (id: string, k?: MediaAsset["kind"]) =>
    media.filter((a) => a.modelId === id && (!k || a.kind === k)).length;

  const filtered = media.filter((a) => {
    if (modelId !== "all" && a.modelId !== modelId) return false;
    if (kind !== "all" && a.kind !== kind) return false;
    return (
      !query.trim() || a.name.toLowerCase().includes(query.trim().toLowerCase())
    );
  });

  // Une section par modèle : on distingue d'un coup d'œil à qui appartient chaque contenu.
  const sections = [
    ...models.map((m) => ({
      id: m.id,
      name: m.name,
      items: filtered.filter((a) => a.modelId === m.id),
    })),
    {
      id: "none",
      name: "Sans modèle",
      items: filtered.filter((a) => !models.some((m) => m.id === a.modelId)),
    },
  ].filter((s) => s.items.length > 0);

  const onFiles = async (files: FileList | null) => {
    const target = uploadModel || (modelId !== "all" ? modelId : models[0]?.id);
    if (!files || !target) return;
    setUploading(true);
    setError("");
    try {
      const uploaded = await Promise.all(
        Array.from(files)
          .filter((file) => /^(image|video)\//.test(file.type))
          .map((file) => uploadWorkspaceMedia(target, file)),
      );
      set((current) => ({
        ...current,
        media: [...uploaded, ...current.media],
      }));
      setPanel(null);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Import impossible.",
      );
    } finally {
      setUploading(false);
    }
  };

  const addModel = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const input: CreatorModelInput = {
      name: form.name.trim(),
      description: form.description,
      languages: form.languages,
      availability: form.availability,
      notes: form.notes,
    };
    try {
      const created = await createCreatorModel(input);
      set((current) => ({ ...current, models: [...current.models, created] }));
      setModelId(created.id);
      setError("");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Création du modèle impossible.",
      );
      return;
    }
    setForm({
      name: "",
      description: "",
      languages: "",
      availability: "",
      notes: "",
    });
    setPanel(null);
  };

  const removeAsset = async (id: string) => {
    setError("");
    try {
      await deleteWorkspaceMedia(id);
      set((current) => ({
        ...current,
        media: current.media.filter((asset) => asset.id !== id),
      }));
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Suppression impossible.",
      );
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHead
        title="Médias"
        sub="Bibliothèque des contenus, classés par modèle"
      >
        {isAdmin && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setPanel(panel === "model" ? null : "model")}
            >
              <Plus className="mr-2 h-4 w-4" />
              Ajouter un modèle
            </Button>
            <Button
              disabled={!models.length}
              onClick={() => {
                setUploadModel(
                  modelId !== "all" ? modelId : (models[0]?.id ?? ""),
                );
                setPanel(panel === "upload" ? null : "upload");
              }}
            >
              <Upload className="mr-2 h-4 w-4" />
              Importer des médias
            </Button>
          </div>
        )}
      </PageHead>

      {error && (
        <p role="alert" className="border-b px-8 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {panel === "upload" && (
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-b bg-card/40 px-8 py-4 animate-in fade-in slide-in-from-top-1 duration-200">
          <label
            className="text-sm text-muted-foreground"
            htmlFor="upload-model"
          >
            Pour le modèle
          </label>
          <select
            id="upload-model"
            value={uploadModel}
            onChange={(e) => setUploadModel(e.target.value)}
            className={cn(field, "w-48")}
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-primary/50 px-4 text-sm text-primary transition-colors hover:bg-primary/10">
            <Upload className="h-4 w-4" />
            Choisir des photos ou vidéos
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                void onFiles(e.target.files);
                e.currentTarget.value = "";
              }}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            {uploading
              ? "Import des fichiers…"
              : "Fichiers enregistrés dans la bibliothèque de l’agence."}
          </p>
          <button
            onClick={() => setPanel(null)}
            aria-label="Fermer"
            className="ml-auto text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {panel === "model" && (
        <form
          onSubmit={addModel}
          className="grid shrink-0 gap-3 border-b bg-card/40 px-8 py-4 animate-in fade-in slide-in-from-top-1 duration-200 md:grid-cols-4"
        >
          <input
            className={field}
            placeholder="Nom du modèle"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
          <input
            className={field}
            placeholder="Langues"
            value={form.languages}
            onChange={(e) => setForm({ ...form, languages: e.target.value })}
          />
          <input
            className={field}
            placeholder="Disponibilités"
            value={form.availability}
            onChange={(e) => setForm({ ...form, availability: e.target.value })}
          />
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              Créer
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPanel(null)}
            >
              Annuler
            </Button>
          </div>
          <input
            className={cn(field, "md:col-span-2")}
            placeholder="Présentation"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <input
            className={cn(field, "md:col-span-2")}
            placeholder="Notes internes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </form>
      )}

      <div className="flex min-h-0 flex-1">
        {/* ---------------------- Rail des modèles ---------------------- */}
        <aside className="w-64 shrink-0 space-y-1 overflow-auto border-r p-3">
          {[
            { id: "all", name: "Tous les modèles", total: media.length },
            ...models.map((m) => ({
              id: m.id,
              name: m.name,
              total: countOf(m.id),
            })),
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setModelId(m.id)}
              className={cn(
                "relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                modelId === m.id ? "bg-accent/70" : "hover:bg-accent/30",
              )}
            >
              {modelId === m.id && (
                <span className="absolute top-3 bottom-3 left-0 w-0.5 rounded-full bg-primary" />
              )}
              {m.id === "all" ? (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                  <ImageIcon className="h-4 w-4" />
                </span>
              ) : (
                <Avatar name={m.name} size={36} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {m.name}
                </span>
                {m.id !== "all" && (
                  <span className="text-[11px] text-muted-foreground">
                    {countOf(m.id, "image")} photos · {countOf(m.id, "video")}{" "}
                    vidéos
                  </span>
                )}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {m.total}
              </span>
            </button>
          ))}
          {!models.length && (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              Aucun modèle enregistré.
            </p>
          )}
        </aside>

        {/* ---------------------------- Grille ---------------------------- */}
        <section className="min-w-0 flex-1 overflow-auto px-8 py-6">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <label className="relative block w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un média"
                className={cn(field, "pl-9")}
              />
            </label>
            <div className="flex gap-1.5">
              {(
                [
                  ["all", "Tout"],
                  ["image", "Photos"],
                  ["video", "Vidéos"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setKind(k)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs transition-colors",
                    kind === k
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {!sections.length && (
            <p className="py-16 text-center text-muted-foreground">
              {media.length
                ? "Aucun média ne correspond."
                : "Aucun média enregistré."}
            </p>
          )}

          <div className="space-y-10">
            {sections.map((section) => (
              <div key={section.id}>
                <div className="mb-4 flex items-center gap-3">
                  <Avatar name={section.name} size={28} />
                  <h2 className="font-display text-sm font-bold tracking-wide">
                    {section.name}
                  </h2>
                  <span className="text-xs text-muted-foreground">
                    {section.items.length} contenu
                    {section.items.length > 1 ? "s" : ""}
                  </span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {section.items.map((a) => (
                    <article
                      key={a.id}
                      className="group overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary/40"
                    >
                      <div className="relative">
                        <MediaAssetView
                          asset={a}
                          className="aspect-[4/3] min-h-0"
                        />
                        <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                          {a.kind === "video" ? (
                            <Film className="h-3 w-3" />
                          ) : (
                            <ImageIcon className="h-3 w-3" />
                          )}
                          {a.kind === "video" ? "Vidéo" : "Photo"}
                        </span>
                        {isAdmin && (
                          <button
                            onClick={() => void removeAsset(a.id)}
                            aria-label={`Supprimer ${a.name}`}
                            className="absolute top-2 right-2 hidden h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors group-hover:flex hover:bg-destructive focus-visible:flex"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="p-3">
                        <p className="truncate text-sm font-medium">{a.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatSize(a.size)} ·{" "}
                          {new Date(a.createdAt).toLocaleDateString("fr-FR", {
                            day: "2-digit",
                            month: "short",
                          })}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
