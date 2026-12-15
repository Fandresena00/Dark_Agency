import { CrmProvider } from "@/lib/crm-store";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "DARK AGENCY — CRM",
    template: "%s — DARK AGENCY",
  },
  description: "CRM de messagerie et de gestion d'équipe de DARK AGENCY",
  icons: {
    icon: "/logo.svg",
    apple: "/logo.svg",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className="dark">
      <body>
        <CrmProvider>{children}</CrmProvider>
      </body>
    </html>
  );
}
