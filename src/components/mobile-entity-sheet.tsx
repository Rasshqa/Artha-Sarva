"use client";

import { Building2, Check, Plus } from "lucide-react";
import { useEntityWorkspace } from "./entity-context";
import { ResponsiveSheet } from "./ui/responsive-sheet";
import { StatusBadge } from "./ui/status-badge";

export function MobileEntitySheet({
  open,
  onClose,
  onOpenCreateEntity,
}: {
  open: boolean;
  onClose: () => void;
  onOpenCreateEntity: () => void;
}) {
  const { entities, activeEntityId, loadingContext, resetting, switchEntity } =
    useEntityWorkspace();

  function handleSelectEntity(entityId: string) {
    onClose();
    if (entityId !== activeEntityId) {
      void switchEntity(entityId);
    }
  }

  function handleCreateClick() {
    onClose();
    onOpenCreateEntity();
  }

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Pilih Entitas Aktif"
      description="Beralih pembukuan antar Entitas UMKM atau buat Entitas baru dengan Daftar Akun SAK EMKM."
      maxWidthClass="max-w-lg"
      testId="mobile-entity-sheet"
    >
      <div className="flex flex-col gap-2.5">
        {entities.map((entity) => {
          const isSelected = entity.id === activeEntityId;
          return (
            <button
              key={entity.id}
              type="button"
              disabled={loadingContext || resetting}
              onClick={() => handleSelectEntity(entity.id)}
              aria-pressed={isSelected}
              className={`flex min-h-[60px] w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors duration-150 ease-out disabled:opacity-60 ${
                isSelected
                  ? "border-[#1A73E8] bg-[#E8F0FE]/60"
                  : "border-[#DADCE0] bg-[#FFFFFF] hover:bg-[#F1F3F4]"
              }`}
            >
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <Building2
                    className={`h-4 w-4 shrink-0 ${
                      isSelected ? "text-[#0B57D0]" : "text-[#5F6368]"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[14px] font-semibold text-[#1F1F1F]">
                    {entity.name}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge
                    variant={entity.taxStatus === "PKP" ? "info" : "success"}
                  >
                    {entity.taxStatus === "PKP" ? "PKP" : "Non-PKP"}
                  </StatusBadge>
                  <StatusBadge variant="neutral">
                    {entity.taxpayerType === "BADAN"
                      ? "Badan"
                      : "Orang Pribadi"}
                  </StatusBadge>
                </div>
              </div>

              {isSelected && (
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-[#FFFFFF]">
                  <Check className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleCreateClick}
        data-testid="mobile-open-create-entity-button"
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0]"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        <span>Entitas Baru</span>
      </button>
    </ResponsiveSheet>
  );
}
