"use client";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { useCrm } from "@/lib/crm-store";
import {
  BarChart3,
  BookText,
  CalendarDays,
  Images,
  Inbox,
  ListTodo,
  LogOut,
  Share2,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

export default function AppLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const { me, authRole, conversations, error, refresh, authLoading, logout } =
    useCrm();

  useEffect(() => {
    if (!authLoading && !me) router.replace("/");
  }, [authLoading, me, router]);
  if (authLoading) return null;
  if (!me) return null;
  const queue = conversations.filter(
    (c) => c.inQueue && c.assignedTo === me.id,
  ).length;
  const items = [
    { href: "/app/discussions", label: "Discussions", icon: Inbox },
    { href: "/app/file", label: "Ma file", icon: ListTodo, badge: queue },
    { href: "/app/medias", label: "Médias", icon: Images },
    { href: "/app/scripts", label: "Scripts", icon: BookText },
    { href: "/app/stats", label: "Statistiques", icon: BarChart3 },
    { href: "/app/classement", label: "Classement", icon: Trophy },
    { href: "/app/portefeuille", label: "Portefeuille", icon: Wallet },
    ...(authRole === "ADMIN" || authRole === "SUPER_ADMIN"
      ? [
          { href: "/app/compta", label: "Comptabilité", icon: Wallet },
          { href: "/app/equipe", label: "Équipe", icon: Users },
          { href: "/app/admin", label: "Administration", icon: ShieldCheck },
          {
            href: "/app/reseaux-sociaux",
            label: "Réseaux sociaux",
            icon: Share2,
          },
        ]
      : []),
    ...(authRole === "ADMIN" ||
    authRole === "SUPER_ADMIN" ||
    authRole === "MANAGER"
      ? [
          {
            href: "/app/emploi-du-temps",
            label: "Emploi du temps",
            icon: CalendarDays,
          },
        ]
      : []),
  ];

  return (
    <div className="flex h-screen">
      <aside className="flex w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
        <div className="flex items-center gap-2 px-5 py-5">
          <Logo size={32} />
          <span className="font-display text-sm font-black tracking-widest">
            DARK <span className="text-primary">AGENCY</span>
          </span>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {items.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent ${active ? "bg-sidebar-accent text-primary font-medium" : ""}`}
              >
                <item.icon className="h-4 w-4" />
                <span className="flex-1">{item.label}</span>
                {"badge" in item &&
                  typeof item.badge === "number" &&
                  item.badge > 0 && (
                    <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">
                      {item.badge}
                    </span>
                  )}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <div className="mb-2 flex items-center gap-2 px-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-sm font-bold text-primary">
              {me.name[0]}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{me.name}</p>
              <p className="text-xs text-muted-foreground">
                {authRole === "SUPER_ADMIN"
                  ? "Super administrateur"
                  : authRole === "ADMIN"
                    ? "Administrateur"
                    : authRole === "MANAGER"
                      ? "Manager"
                      : "Agent"}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={loggingOut}
            onClick={async () => {
              setLoggingOut(true);
              try {
                await logout();
              } finally {
                router.replace("/");
              }
            }}
          >
            {loggingOut ? (
              <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
            ) : (
              <LogOut className="mr-2 h-4 w-4" />
            )}
            {loggingOut ? "Déconnexion…" : "Déconnexion"}
          </Button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-auto">
        {error && (
          <div
            role="alert"
            className="flex items-center gap-3 border-b px-6 py-2 text-sm text-destructive"
          >
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={() => void refresh()}>
              Réessayer
            </Button>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
