"use client";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@demo.local");
  const [password, setPassword] = useState("demo");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    router.replace("/app/discussions");
    setBusy(false);
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-125 w-175 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
      <form
        onSubmit={submit}
        className="relative w-full max-w-sm rounded-2xl border bg-card/80 p-8 shadow-2xl backdrop-blur"
      >
        <div className="mb-8 flex flex-col items-center gap-3">
          <Logo size={64} />
          <h1 className="font-display text-2xl font-black tracking-widest">
            DARK <span className="text-primary" />
            AGENCY
          </h1>
          <p className="text-sm text-muted-foreground">Connexion</p>
        </div>
        <label className="mb-1 block text-sm" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="mb-4 w-full rounded-lg border bg-background px-3 py-2"
        />
        <label className="mb-1 block text-sm" htmlFor="password">
          Mot de passe
        </label>
        <input
          id="password"
          type="password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mb-4 w-full rounded-lg border bg-background px-3 py-2"
        />
        <Button disabled={busy} className="h-auto w-full py-2.5 font-semibold">
          {busy ? "En cours…" : "Se connecter"}
        </Button>
      </form>
    </main>
  );
}
