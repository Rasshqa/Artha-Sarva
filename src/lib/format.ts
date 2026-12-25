const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export function toIsoDate(value: Date | string): string {
  if (value instanceof Date) {
    // node-postgres parses SQL DATE columns as local-midnight Date instances;
    // reading local calendar parts prevents UTC-offset day shifting (e.g. WIB).
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

export function formatIdr(amount: number): string {
  return idrFormatter.format(Math.round(amount));
}

export function formatDateId(isoDate: string): string {
  if (!isoDate) return "-";
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return dateFormatter.format(d);
}

export function formatDateTimeId(isoTimestamp: string): string {
  if (!isoTimestamp) return "-";
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  return dateTimeFormatter.format(d);
}
