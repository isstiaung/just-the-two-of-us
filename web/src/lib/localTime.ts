// Times are stored in UTC; a day or a month belongs to the person looking.
// The browser sends its offset from UTC in minutes (ahead is positive), and
// this turns it into the modifier SQLite's date functions take. Anything that
// is not a whole number of minutes within a day's reach counts as none.
export function localShift(offset: string | null | undefined): string {
  const shift = offsetMinutes(offset);
  return `${shift < 0 ? '-' : '+'}${Math.abs(shift)} minutes`;
}

// The same offset as a number of minutes (0 when it is not a usable one).
export function offsetMinutes(offset: string | null | undefined): number {
  const minutes = Number(offset);
  return offset != null && offset !== '' && Number.isInteger(minutes) && Math.abs(minutes) <= 14 * 60 ? minutes : 0;
}

// A UTC timestamp as the viewer's own clock reads it: 'YYYY-MM-DDTHH:MM…'.
// Slice it for the local day (10) or month (7).
export function localIso(utc: string, minutes: number): string {
  return new Date(Date.parse(utc) + minutes * 60_000).toISOString();
}

// The two UTC instants a calendar year runs between, where the viewer is.
export function yearBounds(year: number, minutes: number): [string, string] {
  const at = (y: number) => new Date(Date.UTC(y, 0, 1) - minutes * 60_000).toISOString();
  return [at(year), at(year + 1)];
}
