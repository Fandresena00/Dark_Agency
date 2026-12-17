import type { Invoice } from "./crm-types";
import { walletDate } from "./wallet";

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const eur = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export function invoiceNumber(existingCount: number, at: number) {
  return `DA-${new Date(at).getFullYear()}-${String(existingCount + 1).padStart(4, "0")}`;
}

/** Facture imprimable (enregistrable en PDF depuis la boîte d'impression du navigateur). */
export function buildInvoiceHtml(inv: Invoice) {
  const day = (at: number) =>
    walletDate(at, { day: "numeric", month: "long", year: "numeric" });
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Facture ${esc(inv.number)}</title>
<style>
 *{box-sizing:border-box} body{font:14px/1.55 system-ui,-apple-system,sans-serif;color:#111;margin:0;background:#f3f4f6}
 .page{max-width:780px;margin:32px auto;background:#fff;padding:56px;border-radius:12px;box-shadow:0 4px 24px rgba(0,0,0,.08)}
 header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:40px}
 h1{font-size:28px;letter-spacing:.12em;margin:0;color:#1d4ed8} .num{color:#6b7280;margin-top:4px}
 .grid{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-bottom:32px}
 .label{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#6b7280;margin-bottom:6px}
 table{width:100%;border-collapse:collapse;margin-bottom:16px} th{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#6b7280;text-align:left;padding:10px 0;border-bottom:1px solid #e5e7eb}
 td{padding:12px 0;border-bottom:1px solid #f1f5f9} td:last-child,th:last-child{text-align:right}
 .total{display:flex;justify-content:flex-end;gap:32px;font-size:18px;font-weight:700;margin-top:8px} .muted{color:#6b7280;font-size:12px}
 .pay{margin-top:32px;padding:16px;border-radius:8px;background:#f8fafc;font-size:13px} .mono{font-family:ui-monospace,monospace;word-break:break-all}
 .bar{max-width:780px;margin:24px auto 0;text-align:right} button{font:inherit;padding:8px 16px;border-radius:8px;border:0;background:#1d4ed8;color:#fff;cursor:pointer}
 @media print{body{background:#fff}.page{box-shadow:none;margin:0;padding:24px}.bar{display:none}}
</style></head><body>
<div class="bar"><button onclick="window.print()">Imprimer / Enregistrer en PDF</button></div>
<div class="page">
 <header><div><h1>FACTURE</h1><div class="num">N° ${esc(inv.number)}</div></div><div style="text-align:right"><div class="label">Date d'émission</div>${day(inv.at)}</div></header>
 <div class="grid">
  <div><div class="label">De</div><strong>${esc(inv.memberName)}</strong><br><span class="muted">${esc(inv.memberLogin)}</span></div>
  <div><div class="label">À</div><strong>DARK AGENCY</strong></div>
 </div>
 <div class="label">Période</div><p style="margin-top:0">Du ${day(inv.periodStart)} au ${day(inv.periodEnd - 1)}</p>
 <table><thead><tr><th>Description</th><th>Montant</th></tr></thead><tbody>
 ${inv.lines.map((l) => `<tr><td>${esc(l.label)}</td><td>${eur(l.amountEur)}</td></tr>`).join("")}
 </tbody></table>
 <div class="total"><span>Total</span><span>${eur(inv.totalEur)}</span></div>
 <p class="muted" style="text-align:right;margin-top:4px">≈ ${inv.totalUsd.toLocaleString("fr-FR", { style: "currency", currency: "USD" })} · règlement en ${esc(inv.currency)}</p>
 <div class="pay"><div class="label">Règlement</div>${esc(inv.currency)} sur Solana<br>
  ${inv.address ? `<span class="mono">${esc(inv.address)}</span>` : `<span class="muted">Adresse de portefeuille non renseignée</span>`}</div>
</div></body></html>`;
}

export function openInvoice(inv: Invoice) {
  const url = URL.createObjectURL(
    new Blob([buildInvoiceHtml(inv)], { type: "text/html" }),
  );
  window.open(url, "_blank");
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
