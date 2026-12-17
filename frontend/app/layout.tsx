import { CrmProvider } from "@/lib/crm-store";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "DARK AGENCY — CRM",
    template: "%s — DARK AGENCY",
  },
  description:
    "CRM de messagerie, gestion d'équipe et suivi commercial de DARK AGENCY.",
  applicationName: "DARK AGENCY CRM",
  keywords: [
    "DARK AGENCY",
    "CRM",
    "messagerie",
    "gestion d'équipe",
    "suivi commercial",
  ],
  authors: [{ name: "DARK AGENCY" }],
  creator: "DARK AGENCY",
  publisher: "DARK AGENCY",
  category: "business",
  referrer: "origin-when-cross-origin",
  formatDetection: {
    telephone: false,
    date: false,
    address: false,
    email: false,
    url: false,
  },
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
  icons: {
    icon: "/logo.svg",
    shortcut: "/logo.svg",
    apple: "/logo.svg",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "DARK AGENCY CRM",
    title: "DARK AGENCY — CRM",
    description:
      "CRM de messagerie, gestion d'équipe et suivi commercial de DARK AGENCY.",
    images: [
      {
        url: "/logo.svg",
        alt: "Logo DARK AGENCY",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "DARK AGENCY — CRM",
    description:
      "CRM de messagerie, gestion d'équipe et suivi commercial de DARK AGENCY.",
    images: ["/logo.svg"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#09090b" }],
  colorScheme: "dark",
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
