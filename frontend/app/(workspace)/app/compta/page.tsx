"use client";

import { MediaAssetView } from "@/components/MediaAssetView";
import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import { Avatar, eur } from "@/lib/crm-parts";
import { useCrm } from "@/lib/crm-store";
import { PAY_ROLE_LABEL, commissionPct, payRoleOf } from "@/lib/payout-config";
import { cn } from "@/lib/utils";
import { computeWallets, paymentWeek } from "@/lib/wallet";
import { ChevronRight, Download, ExternalLink, Search } from "lucide-react";
import { Fragment, useMemo, useState } from "react";

const PERIODS = [
  { key: 1, label: "30 jours" },
  { key: 3, label: "3 mois" },
  { key: 6, label: "6 mois" },
] as const;
const PAGE = 30;

const field =
  "h-10 rounded-lg border bg-card px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60";
const when = (at: number) =>
  new Date(at).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function ComptaPage() {
  const { sales, members, media, models, payouts, me } = useCrm();
  const [now] = useState(() => Date.now());

  const [months, setMonths] = useState<1 | 3 | 6>(6);
  const [client, setClient] = useState("all");
  const [agentId, setAgentId] = useState("all");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [open, setOpen] = useState<string>();
  const [shown, setShown] = useState(PAGE);

  const rangeStart = useMemo(() => {
    const d = new Date(now);
    if (months === 1) d.setDate(d.getDate() - 30);
    else d.setMonth(d.getMonth() - months);
    return d.getTime();
  }, [now, months]);

  // Historique limité à 6 mois, puis filtres.
  const inRange = useMemo(
    () =>
      sales
        .filter((s) => s.at >= rangeStart && s.at <= now)
        .sort((a, b) => b.at - a.at),
    [sales, rangeStart, now],
  );
  const clients = useMemo(
    () =>
      [...new Set(inRange.map((s) => s.fan))].sort((a, b) =>
        a.localeCompare(b, "fr"),
      ),
    [inRange],
  );
  const sellers = members.filter(
    (m) => payRoleOf(m) && payRoleOf(m) !== "MANAGER",
  );

  const minV = min === "" ? undefined : Number(min.replace(",", "."));
  const maxV = max === "" ? undefined : Number(max.replace(",", "."));
  const filtered = inRange.filter(
    (s) =>
      (client === "all" || s.fan === client) &&
      (agentId === "all" || s.agentId === agentId) &&
      (minV === undefined || Number.isNaN(minV) || s.amount >= minV) &&
      (maxV === undefined || Number.isNaN(maxV) || s.amount <= maxV),
  );
  const filtersActive =
    client !== "all" || agentId !== "all" || min !== "" || max !== "";

  const total = filtered.reduce((s, x) => s + x.amount, 0);
  const uniqueClients = new Set(filtered.map((s) => s.fan)).size;

  // Bilan de la période (sans les filtres) : brut, salaires versés/dus, net agence.
  const balance = useMemo(() => {
    const gross = inRange.reduce((s, x) => s + x.amount, 0);
    const firstWeek = paymentWeek(rangeStart).start;
    const salaries = computeWallets(members, sales, payouts, now)
      .flatMap((w) => w.weeks)
      .filter((r) => r.start >= firstWeek)
      .reduce((s, r) => s + r.salary, 0);
    return { gross, salaries, net: gross - salaries };
  }, [inRange, members, sales, payouts, now, rangeStart]);

  if (me?.role !== "admin") {
    return (
      <p className="p-8 text-muted-foreground">Réservé aux administrateurs.</p>
    );
  }

  const member = (id: string) => members.find((m) => m.id === id);
  const reset = () => {
    setClient("all");
    setAgentId("all");
    setMin("");
    setMax("");
    setShown(PAGE);
  };

  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [
      [
        "Date",
        "Client",
        "Profil client",
        "Article",
        "Chatteur",
        "Montant (EUR)",
      ]
        .map(esc)
        .join(";"),
      ...filtered.map((s) =>
        [
          when(s.at),
          s.fan,
          s.fanProfileUrl ?? "",
          s.label,
          member(s.agentId)?.name ?? "",
          s.amount.toFixed(2),
        ]
          .map(esc)
          .join(";"),
      ),
    ];
    const url = URL.createObjectURL(
      new Blob(["\ufeff" + lines.join("\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `ventes-${new Date(now).toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full overflow-auto">
      <PageHead
        title="Comptabilité"
        sub="Toutes les ventes, par client et par chatteur · historique sur 6 mois"
      >
        <Button
          variant="outline"
          onClick={exportCsv}
          disabled={!filtered.length}
        >
          <Download className="mr-2 h-4 w-4" />
          Exporter en CSV
        </Button>
      </PageHead>

      <div className="space-y-6 p-8">
        {/* ----------------------------- Bilan ----------------------------- */}
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            ["Brut", balance.gross, "text-foreground"],
            ["Salaires agents & managers", balance.salaries, "text-foreground"],
            ["Net agence", balance.net, "text-primary"],
          ].map(([label, value, cls]) => (
            <div
              key={label as string}
              className="rounded-2xl border bg-card p-5"
            >
              <p className="text-xs text-muted-foreground">{label as string}</p>
              <p
                className={cn(
                  "font-display mt-1 text-2xl font-bold tabular-nums",
                  cls as string,
                )}
              >
                {eur(value as number)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Période sélectionnée · hors filtres
              </p>
            </div>
          ))}
        </div>

        {/* ---------------------------- Filtres ---------------------------- */}
        <section className="rounded-2xl border bg-card p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div
              className="flex rounded-lg bg-secondary p-0.5"
              role="tablist"
              aria-label="Période"
            >
              {PERIODS.map((p) => (
                <button
                  key={p.key}
                  role="tab"
                  aria-selected={months === p.key}
                  onClick={() => {
                    setMonths(p.key);
                    setShown(PAGE);
                  }}
                  className={cn(
                    "rounded-md px-3.5 py-2 text-sm transition-colors",
                    months === p.key
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <label className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <select
                value={client}
                onChange={(e) => {
                  setClient(e.target.value);
                  setShown(PAGE);
                }}
                aria-label="Filtrer par client"
                className={cn(field, "w-52 pl-9")}
              >
                <option value="all">Tous les clients</option>
                {clients.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <select
              value={agentId}
              onChange={(e) => {
                setAgentId(e.target.value);
                setShown(PAGE);
              }}
              aria-label="Filtrer par chatteur"
              className={cn(field, "w-52")}
            >
              <option value="all">Tous les chatteurs</option>
              {sellers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <input
                value={min}
                onChange={(e) => setMin(e.target.value)}
                inputMode="decimal"
                placeholder="Min €"
                aria-label="Montant minimum"
                className={cn(field, "w-24 text-right tabular-nums")}
              />
              <span className="text-muted-foreground">–</span>
              <input
                value={max}
                onChange={(e) => setMax(e.target.value)}
                inputMode="decimal"
                placeholder="Max €"
                aria-label="Montant maximum"
                className={cn(field, "w-24 text-right tabular-nums")}
              />
            </div>

            {filtersActive && (
              <Button variant="ghost" onClick={reset}>
                Réinitialiser
              </Button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {filtered.length} vente{filtered.length > 1 ? "s" : ""} ·{" "}
            {eur(total)} · {uniqueClients} client{uniqueClients > 1 ? "s" : ""}
            {filtered.length
              ? ` · panier moyen ${eur(Math.round(total / filtered.length))}`
              : ""}
          </p>
        </section>

        {/* ----------------------------- Table ----------------------------- */}
        <section className="overflow-hidden rounded-2xl border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-secondary/40 text-left text-xs text-muted-foreground">
                  <th className="w-10 px-3 py-3" />
                  <th className="px-3 py-3 font-medium">Date et heure</th>
                  <th className="px-3 py-3 font-medium">Client</th>
                  <th className="px-3 py-3 font-medium">Article</th>
                  <th className="px-3 py-3 font-medium">Chatteur</th>
                  <th className="px-6 py-3 text-right font-medium">Montant</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, shown).map((s) => {
                  const seller = member(s.agentId);
                  const expanded = open === s.id;
                  const asset = media.find((a) => a.id === s.mediaId);
                  const modelName = models.find(
                    (m) => m.id === (s.modelId ?? asset?.modelId),
                  )?.name;
                  const role = seller ? payRoleOf(seller) : null;
                  const sellerSales = inRange.filter(
                    (x) => x.agentId === s.agentId,
                  );
                  const clientSales = inRange.filter((x) => x.fan === s.fan);
                  return (
                    <Fragment key={s.id}>
                      <tr
                        onClick={() => setOpen(expanded ? undefined : s.id)}
                        className={cn(
                          "cursor-pointer border-b transition-colors",
                          expanded ? "bg-accent/40" : "hover:bg-accent/20",
                        )}
                        aria-expanded={expanded}
                      >
                        <td className="px-3 py-3">
                          <ChevronRight
                            className={cn(
                              "h-4 w-4 text-muted-foreground transition-transform",
                              expanded && "rotate-90",
                            )}
                          />
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {when(s.at)}
                        </td>
                        <td className="px-3 py-3">
                          <span className="flex items-center gap-2">
                            <span className="font-medium">{s.fan}</span>
                            {s.fanProfileUrl && (
                              <a
                                href={s.fanProfileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                aria-label={`Ouvrir le profil de ${s.fan}`}
                                className="text-muted-foreground transition-colors hover:text-primary"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">
                          {s.label}
                        </td>
                        <td className="px-3 py-3">
                          <span className="flex items-center gap-2">
                            <Avatar name={seller?.name ?? "?"} size={24} />
                            {seller?.name ?? "—"}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right font-semibold text-primary tabular-nums">
                          {eur(s.amount)}
                        </td>
                      </tr>

                      {expanded && (
                        <tr className="border-b bg-background/40">
                          <td
                            colSpan={6}
                            className="animate-in fade-in slide-in-from-top-1 p-5 duration-200"
                          >
                            <div className="grid gap-6 lg:grid-cols-[280px_1fr_1fr]">
                              <div>
                                <p className="mb-2 text-xs font-semibold">
                                  Contenu vendu
                                </p>
                                {asset ? (
                                  <>
                                    <MediaAssetView
                                      asset={asset}
                                      className="aspect-video min-h-0 rounded-xl"
                                    />
                                    <p className="mt-2 truncate text-sm font-medium">
                                      {asset.name}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {asset.kind === "video"
                                        ? "Vidéo"
                                        : "Photo"}
                                      {modelName ? ` · ${modelName}` : ""}
                                    </p>
                                  </>
                                ) : (
                                  <p className="rounded-xl bg-secondary/50 p-4 text-sm text-muted-foreground">
                                    Aucun média associé à cette vente.
                                  </p>
                                )}
                              </div>

                              <div>
                                <p className="mb-2 text-xs font-semibold">
                                  Profil client
                                </p>
                                <div className="flex items-center gap-3">
                                  <Avatar name={s.fan} size={40} />
                                  <div className="min-w-0">
                                    <p className="font-medium">{s.fan}</p>
                                    {s.fanProfileUrl ? (
                                      <a
                                        href={s.fanProfileUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-1 truncate text-xs text-primary hover:underline"
                                      >
                                        {s.fanProfileUrl.replace(
                                          /^https?:\/\//,
                                          "",
                                        )}
                                        <ExternalLink className="h-3 w-3 shrink-0" />
                                      </a>
                                    ) : (
                                      <p className="text-xs text-muted-foreground">
                                        Lien du compte non renseigné
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                                  <div className="rounded-lg bg-secondary/50 p-3">
                                    <dt className="text-xs text-muted-foreground">
                                      Dépensé
                                    </dt>
                                    <dd className="font-semibold tabular-nums">
                                      {eur(
                                        clientSales.reduce(
                                          (t, x) => t + x.amount,
                                          0,
                                        ),
                                      )}
                                    </dd>
                                  </div>
                                  <div className="rounded-lg bg-secondary/50 p-3">
                                    <dt className="text-xs text-muted-foreground">
                                      Achats
                                    </dt>
                                    <dd className="font-semibold tabular-nums">
                                      {clientSales.length}
                                    </dd>
                                  </div>
                                </dl>
                              </div>

                              <div>
                                <p className="mb-2 text-xs font-semibold">
                                  Chatteur titulaire
                                </p>
                                <div className="flex items-center gap-3">
                                  <Avatar
                                    name={seller?.name ?? "?"}
                                    size={40}
                                  />
                                  <div className="min-w-0">
                                    <p className="font-medium">
                                      {seller?.name ?? "Inconnu"}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">
                                      {seller?.login}
                                    </p>
                                  </div>
                                </div>
                                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                                  <div className="rounded-lg bg-secondary/50 p-3">
                                    <dt className="text-xs text-muted-foreground">
                                      Rôle
                                    </dt>
                                    <dd className="font-semibold">
                                      {role ? PAY_ROLE_LABEL[role] : "—"}
                                    </dd>
                                  </div>
                                  <div className="rounded-lg bg-secondary/50 p-3">
                                    <dt className="text-xs text-muted-foreground">
                                      Commission
                                    </dt>
                                    <dd className="font-semibold tabular-nums">
                                      {role ? `${commissionPct(role)} %` : "—"}
                                    </dd>
                                  </div>
                                  <div className="rounded-lg bg-secondary/50 p-3">
                                    <dt className="text-xs text-muted-foreground">
                                      Ventes (période)
                                    </dt>
                                    <dd className="font-semibold tabular-nums">
                                      {sellerSales.length}
                                    </dd>
                                  </div>
                                  <div className="rounded-lg bg-secondary/50 p-3">
                                    <dt className="text-xs text-muted-foreground">
                                      CA (période)
                                    </dt>
                                    <dd className="font-semibold tabular-nums">
                                      {eur(
                                        sellerSales.reduce(
                                          (t, x) => t + x.amount,
                                          0,
                                        ),
                                      )}
                                    </dd>
                                  </div>
                                </dl>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {!filtered.length && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-12 text-center text-muted-foreground"
                    >
                      Aucune vente ne correspond à ces filtres.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filtered.length > shown && (
            <div className="border-t p-2">
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => setShown((n) => n + PAGE)}
              >
                Afficher {Math.min(PAGE, filtered.length - shown)} ventes de
                plus ({filtered.length - shown} restantes)
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
