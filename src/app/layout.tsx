import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Roboto } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import { AppShell } from "@/components/app-shell";
import { ArvaProvider } from "@/components/arva";
import { EntityProvider } from "@/components/entity-context";
import { getServerWorkspaceSession } from "@/lib/auth/session";
import { getEntityContext, listEntities } from "@/services/entities";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-roboto",
  display: "swap",
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Artha Sarva - Ruang Pembukuan Agen AI & SAK EMKM",
  description:
    "Workspace pembukuan berbasis Agen Pembukuan dengan Gerbang Persetujuan manusia dan Buku Besar SAK EMKM untuk UMKM & KJA Indonesia.",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getServerWorkspaceSession();
  const entities = session ? await listEntities(session.ownerScope) : [];
  const initialContext =
    session && entities[0]
      ? await getEntityContext(entities[0].id, session.ownerScope)
      : null;

  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${roboto.variable}`}
    >
      <body className="min-h-screen bg-[#F8F9FA] font-sans text-[#1F1F1F] antialiased">
        <EntityProvider
          initialSession={session}
          initialEntities={entities}
          initialContext={initialContext}
        >
          <ArvaProvider>
            <AppShell>{children}</AppShell>
          </ArvaProvider>
        </EntityProvider>
      </body>
    </html>
  );
}
