// Times are stored in UTC; a day or a month belongs to the person looking.
// The browser sends its offset from UTC in minutes (ahead is positive), and
// this turns it into the modifier SQLite's date functions take. Anything that
// is not a whole number of minutes within a day's reach counts as none.
export function localShift(offset: string | null | undefined): string {
  const minutes = Number(offset);
  const shift = offset != null && offset !== '' && Number.isInteger(minutes) && Math.abs(minutes) <= 14 * 60 ? minutes : 0;
  return `${shift < 0 ? '-' : '+'}${Math.abs(shift)} minutes`;
}
