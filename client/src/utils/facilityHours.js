import { useEffect, useState } from "react";

/** Parse "HH:MM" (24h) to minutes since midnight. */
export function parseHHMM(s) {
  const parts = String(s).trim().split(":");
  if (parts.length < 2) return 0;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/**
 * Whether the facility is open at `now` from its `schedule` (matches server/db seed).
 * Weekday = Mon–Fri; weekend = Sat–Sun (local timezone).
 */
export function isFacilityOpenNow(facility, now = new Date()) {
  if (!facility?.schedule) return false;
  const jsDay = now.getDay();
  const isWeekend = jsDay === 0 || jsDay === 6;
  const slot = isWeekend ? facility.schedule.weekend : facility.schedule.weekday;
  const openM = parseHHMM(slot.open);
  const closeM = parseHHMM(slot.close);
  const nowM = now.getHours() * 60 + now.getMinutes();
  return nowM >= openM && nowM < closeM;
}

/** Re-render about once per minute so open/closed badges stay accurate. */
export function useMinuteTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(id);
  }, []);
  return tick;
}

/** Single facility: updates when the clock rolls to the next minute. */
export function useFacilityOpenNow(facility) {
  useMinuteTick();
  return isFacilityOpenNow(facility);
}
