import { ArvaRecoveryView } from "@/components/ui/arva-recovery-view";

export default function NotFound() {
  return (
    <ArvaRecoveryView
      testId="not-found-view"
      arvaState="analyzing"
      statusLabel="404 • Halaman Tidak Ditemukan"
      statusTone="info"
      title="Alamat ini tidak ada di Artha Sarva"
      description="Halaman yang Anda tuju mungkin sudah dipindahkan atau alamatnya keliru. Mari kembali ke Dashboard untuk melanjutkan pembukuan."
      primaryHref="/dashboard"
      primaryLabel="Kembali ke Dashboard"
      secondaryHref="/"
      secondaryLabel="Halaman Utama"
    />
  );
}
