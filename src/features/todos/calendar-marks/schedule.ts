import { getLocalDateString } from "../../../utils/date";

export function addDays(date: string, days: number) {
  const next = new Date(`${date}T00:00:00`);
  next.setDate(next.getDate() + days);
  return getLocalDateString(next);
}
