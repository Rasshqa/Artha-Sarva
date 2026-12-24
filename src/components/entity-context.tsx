"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type {
  Entity,
  EntityContext,
  TaxStatus,
  TaxpayerType,
  WorkspaceSession,
} from "@/types/domain";

const STORAGE_KEY = "artha-sarva:active-entity-id";

interface CreateEntityPayload {
  name: string;
  taxStatus: TaxStatus;
  taxpayerType: TaxpayerType;
  businessType: string;
  npwp?: string;
  seedSampleData?: boolean;
}

interface EntityWorkspaceValue {
  session: WorkspaceSession | null;
  isAuthenticated: boolean;
  isSandbox: boolean;
  actorLabel: string;
  entities: Entity[];
  activeEntityId: string;
  context: EntityContext | null;
  loadingContext: boolean;
  resetting: boolean;
  notice: string | null;
  clearNotice: () => void;
  showNotice: (message: string) => void;
  refreshContext: () => Promise<void>;
  switchEntity: (entityId: string) => Promise<void>;
  createEntity: (payload: CreateEntityPayload) => Promise<EntityContext>;
  resetDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  enterSandbox: () => Promise<void>;
}

const EntityWorkspaceContext = createContext<EntityWorkspaceValue | null>(null);

export function EntityProvider({
  initialSession = null,
  initialEntities,
  initialContext,
  children,
}: {
  initialSession?: WorkspaceSession | null;
  initialEntities: Entity[];
  initialContext: EntityContext | null;
  children: ReactNode;
}) {
  const [session] = useState<WorkspaceSession | null>(initialSession);
  const [entities, setEntities] = useState<Entity[]>(initialEntities);
  const [activeEntityId, setActiveEntityId] = useState<string>(
    initialContext?.entity.id ?? initialEntities[0]?.id ?? "",
  );
  const [context, setContext] = useState<EntityContext | null>(initialContext);
  const [loadingContext, setLoadingContext] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadEntityContext = useCallback(async (entityId: string) => {
    setLoadingContext(true);
    try {
      const res = await fetch(`/api/entities/${entityId}/context`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("Gagal memuat konteks Entitas");
      }
      const data = (await res.json()) as EntityContext;
      setContext(data);
      setActiveEntityId(data.entity.id);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEY, data.entity.id);
      }
    } finally {
      setLoadingContext(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedId = window.localStorage.getItem(STORAGE_KEY);
    if (
      savedId &&
      savedId !== activeEntityId &&
      entities.some((e) => e.id === savedId)
    ) {
      void loadEntityContext(savedId);
    }
  }, [activeEntityId, entities, loadEntityContext]);

  const switchEntity = useCallback(
    async (entityId: string) => {
      if (!entityId || entityId === activeEntityId) return;
      await loadEntityContext(entityId);
    },
    [activeEntityId, loadEntityContext],
  );

  const createEntity = useCallback(
    async (payload: CreateEntityPayload): Promise<EntityContext> => {
      const res = await fetch("/api/entities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat Entitas baru");
      }
      const created = data as EntityContext;
      setEntities((prev) => [...prev, created.entity]);
      setContext(created);
      setActiveEntityId(created.entity.id);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEY, created.entity.id);
      }
      setNotice(
        `Entitas "${created.entity.name}" berhasil dibuat beserta Daftar Akun SAK EMKM.`,
      );
      return created;
    },
    [],
  );

  const resetDemo = useCallback(async () => {
    setResetting(true);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mereset data demo");
      }
      setEntities(data.entities as Entity[]);
      setActiveEntityId(data.activeEntityId as string);
      setContext(data.activeContext as EntityContext | null);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEY, data.activeEntityId as string);
      }
      setNotice(data.message || "Data demo berhasil dipulihkan ke kondisi awal.");
    } finally {
      setResetting(false);
    }
  }, []);

  const clearNotice = useCallback(() => setNotice(null), []);
  const showNotice = useCallback((message: string) => setNotice(message), []);
  const refreshContext = useCallback(async () => {
    if (!activeEntityId) return;
    await loadEntityContext(activeEntityId);
  }, [activeEntityId, loadEntityContext]);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEY);
      window.location.assign("/");
    }
  }, []);

  const enterSandbox = useCallback(async () => {
    const res = await fetch("/api/auth/sandbox", { method: "POST" });
    if (!res.ok) {
      throw new Error("Gagal beralih ke Sesi Sandbox");
    }
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEY);
      window.location.assign("/dashboard");
    }
  }, []);

  const isAuthenticated = session?.mode === "AUTHENTICATED";
  const isSandbox = !isAuthenticated;
  const actorLabel = session?.actorLabel ?? "Akuntan (Demo)";

  return (
    <EntityWorkspaceContext.Provider
      value={{
        session,
        isAuthenticated,
        isSandbox,
        actorLabel,
        entities,
        activeEntityId,
        context,
        loadingContext,
        resetting,
        notice,
        clearNotice,
        showNotice,
        refreshContext,
        switchEntity,
        createEntity,
        resetDemo,
        signOut,
        enterSandbox,
      }}
    >
      {children}
    </EntityWorkspaceContext.Provider>
  );
}

export function useEntityWorkspace(): EntityWorkspaceValue {
  const ctx = useContext(EntityWorkspaceContext);
  if (!ctx) {
    throw new Error("useEntityWorkspace harus digunakan di dalam EntityProvider");
  }
  return ctx;
}
