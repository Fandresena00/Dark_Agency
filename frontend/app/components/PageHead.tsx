import type { ReactNode } from "react";
export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 border-b px-8 py-6">
      <div><h1 className="font-display text-xl font-bold tracking-wide">{title}</h1>{sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}</div>
      {children}
    </div>
  );
}
export const meta = (t: string, d: string) => ({
  meta: [
    { title: `${t} — DARK AGENCY` }, { name: "description", content: d },
    { property: "og:title", content: `${t} — DARK AGENCY` }, { property: "og:description", content: d },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ],
});
