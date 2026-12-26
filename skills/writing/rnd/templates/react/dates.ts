// Index dates for R&D entries. Entries store ISO days (YYYY-MM-DD); the index
// shows "19 Oct 2026". Formatted in UTC so the label never shifts a day.

const FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatRndDate(iso: string): string {
  return FORMAT.format(new Date(`${iso}T00:00:00Z`));
}

/** "Updated 19 Oct 2026" when the entry changed after it was created, else null. */
export function rndUpdatedLabel(createdAt: string, updatedAt?: string): string | null {
  if (!updatedAt || updatedAt <= createdAt) return null;
  return `Updated ${formatRndDate(updatedAt)}`;
}
