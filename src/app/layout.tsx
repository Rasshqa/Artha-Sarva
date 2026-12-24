import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { getEntityContext, listEntities } from "@/services/entities";
import { EntityProvider } from "@/components/entity-context";
import { AppShell } from "@/components/app-shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Artha Sarva — Ruang Pembukuan Agen AI & SAK EMKM",
  description:
    "Workspace pembukuan berbasis Agen Pembukuan dengan Gerbang Persetujuan manusia dan Buku Besar SAK EMKM untuk UMKM & KJA Indonesia.",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const entities = await listEntities();
  const initialContext = entities[0]
    ? await getEntityContext(entities[0].id)
    : null;

  return (
    <html lang="id">
      <body>
        <EntityProvider
          initialEntities={entities}
          initialContext={initialContext}
        >
          <AppShell>{children}</AppShell>
        </EntityProvider>
      </body>
    </html>
  );
}
