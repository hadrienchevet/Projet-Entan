/** Date du jour au format ISO yyyy-mm-dd (fuseau local). */
export function todayISO(): string {
  return toISO(new Date());
}

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Décale la date du jour de `days` jours (utile pour les données de démo). */
export function daysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function isoToDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Décale une date ISO de `days` jours. */
export function addDaysISO(iso: string, days: number): string {
  const d = isoToDate(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

/** Nombre de jours entre deux dates ISO (`b - a`, positif si b est après a). */
export function diffDays(a: string, b: string): number {
  return Math.round((isoToDate(b).getTime() - isoToDate(a).getTime()) / 86_400_000);
}

/** "2026-06-10" → "10 juin 2026". */
export function formatDate(iso: string | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "2026-06-10" → "10 juin" (court, sans année). */
export function formatDayMonth(iso: string): string {
  return isoToDate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

/** "2026-06-10" → "mercredi 10 juin". */
export function formatDateLong(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Une action est en retard si son échéance est passée et qu'elle n'est pas terminée. */
export function isOverdue(dueDate: string | undefined, status: string): boolean {
  if (!dueDate || status === 'done') return false;
  return dueDate < todayISO();
}

/* --- Jours ouvrés ----------------------------------------------------------
   Le motif de semaine appartient au PROJET : une ligne en 3×8 n'a pas le même
   rythme qu'un bureau d'études, et les deux coexistent dans une même
   entreprise. Numéros ISO : 1 = lundi … 7 = dimanche.
   ⚠️ Les jours fériés ne sont pas encore pris en compte : une durée à cheval
   sur le 25 décembre est optimiste d'un jour. Ils viendront comme une liste
   d'exceptions datées, sans changer l'unité. */

/** Motif par défaut : lundi → vendredi. */
export const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5];

/** Jour ISO d'une date (1 = lundi … 7 = dimanche). */
export function isoWeekday(iso: string): number {
  const d = isoToDate(iso).getDay(); // 0 = dimanche
  return d === 0 ? 7 : d;
}

export function isWorkingDay(iso: string, days: number[] = DEFAULT_WORKING_DAYS): boolean {
  return days.includes(isoWeekday(iso));
}

/**
 * Avance de `n` jours ouvrés (n peut être négatif).
 * `n = 0` renvoie la date, ramenée au prochain jour ouvré si elle n'en est pas un.
 */
export function addWorkingDays(
  iso: string,
  n: number,
  days: number[] = DEFAULT_WORKING_DAYS,
): string {
  const open = days.length ? days : DEFAULT_WORKING_DAYS;
  const step = n < 0 ? -1 : 1;
  let cur = iso;
  // On se cale d'abord sur un jour ouvré, sinon « +0 » pourrait rendre un samedi.
  let garde = 0;
  while (!isWorkingDay(cur, open) && garde++ < 400) cur = addDaysISO(cur, step);
  let reste = Math.abs(n);
  while (reste > 0 && garde++ < 4000) {
    cur = addDaysISO(cur, step);
    if (isWorkingDay(cur, open)) reste--;
  }
  return cur;
}

/** Nombre de jours ouvrés de `a` à `b`, bornes comprises (≥ 1 si a ≤ b). */
export function workingDaysBetween(
  a: string,
  b: string,
  days: number[] = DEFAULT_WORKING_DAYS,
): number {
  const open = days.length ? days : DEFAULT_WORKING_DAYS;
  if (b < a) return workingDaysBetween(b, a, open);
  let n = 0;
  let cur = a;
  let garde = 0;
  while (cur <= b && garde++ < 4000) {
    if (isWorkingDay(cur, open)) n++;
    cur = addDaysISO(cur, 1);
  }
  return Math.max(1, n);
}

/** Libellé court d'un motif : « L M M J V ». */
export function workingDaysLabel(days: number[] = DEFAULT_WORKING_DAYS): string {
  const noms = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  return [1, 2, 3, 4, 5, 6, 7]
    .filter((d) => days.includes(d))
    .map((d) => noms[d - 1])
    .join(' ');
}
