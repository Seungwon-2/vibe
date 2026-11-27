/** Elapsed run time as m:ss, rounded down (179800 → "2:59"). */
export function formatSquadTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}
