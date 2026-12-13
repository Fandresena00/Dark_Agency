"use client";

import { PageHead } from "@/components/PageHead";
import { SolanaWalletPanel } from "@/components/SolanaWalletPanel";

export default function PortefeuillePage() {
  return (
    <div>
      <PageHead title="Portefeuille" sub="Solde et paiements" />
      <div className="p-8">
        <SolanaWalletPanel due={0} editable />
      </div>
    </div>
  );
}
