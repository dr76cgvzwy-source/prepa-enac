// Lecture d'un calendrier .ics (export de l'emploi du temps IUT), entièrement dans le navigateur.
// On ne garde que le type de chaque jour (IUT ou entreprise) et les horaires de cours :
// ni les intitulés, ni les salles, ni les noms des intervenants ne sont enregistrés.
import { toDateStr } from './dates';
import type { CalendarDay, ImportedCalendar } from './planTypes';

export interface IcsEvent {
  start: Date;
  end: Date;
  summary: string;
  allDay: boolean;
}

export interface IcsParseResult {
  events: IcsEvent[];
  recurring: number; // événements répétitifs (RRULE) ignorés
  invalid: number;
}

function unescape(v: string): string {
  return v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
}

/** DTSTART/DTEND : date seule, heure UTC (…Z) ou heure locale (TZID ou heure « flottante »). */
function parseIcsDate(params: string, value: string): { date: Date; allDay: boolean } | null {
  const v = value.trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (m || /VALUE=DATE(?!-)/i.test(params)) {
    m = m ?? /^(\d{4})(\d{2})(\d{2})/.exec(v);
    if (!m) return null;
    return { date: new Date(+m[1], +m[2] - 1, +m[3]), allDay: true };
  }
  m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/.exec(v);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)];
  // Heure avec TZID : on suppose le même fuseau que l'ordinateur (Europe/Paris pour l'IUT).
  const date = m[7] ? new Date(Date.UTC(y, mo, d, h, mi, s)) : new Date(y, mo, d, h, mi, s);
  return { date, allDay: false };
}

export function parseIcs(text: string): IcsParseResult {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const events: IcsEvent[] = [];
  let recurring = 0;
  let invalid = 0;
  let cur: Record<string, { params: string; value: string }> | null = null;
  for (const line of lines) {
    if (line.startsWith('BEGIN:VEVENT')) {
      cur = {};
      continue;
    }
    if (line.startsWith('END:VEVENT')) {
      if (cur) {
        const st = cur.DTSTART && parseIcsDate(cur.DTSTART.params, cur.DTSTART.value);
        const en = cur.DTEND ? parseIcsDate(cur.DTEND.params, cur.DTEND.value) : st;
        if (cur.RRULE) recurring++;
        else if (!st || !en) invalid++;
        else events.push({ start: st.date, end: en.date, summary: unescape(cur.SUMMARY?.value ?? ''), allDay: st.allDay });
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const m = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/.exec(line);
    if (m) cur[m[1]] = { params: m[2], value: m[3] };
  }
  events.sort((a, b) => a.start.getTime() - b.start.getTime());
  return { events, recurring, invalid };
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Résume les événements jour par jour. Un événement dont le titre contient `keyword` = journée entreprise. */
export function buildCalendar(events: IcsEvent[], fileName: string, keyword: string): ImportedCalendar {
  const kw = keyword.trim().toLowerCase();
  const days: Record<string, CalendarDay> = {};
  let from = '';
  let to = '';
  for (const e of events) {
    const date = toDateStr(e.start);
    if (!from || date < from) from = date;
    if (!to || date > to) to = date;
    const isCompany = kw !== '' && e.summary.toLowerCase().includes(kw);
    const d = days[date];
    if (isCompany) {
      if (!d) days[date] = { kind: 'entreprise' };
      continue;
    }
    if (e.allDay) continue; // événement « journée entière » autre qu'entreprise : ignoré
    const s = hhmm(e.start);
    const en = hhmm(e.end);
    if (!d || d.kind === 'entreprise') days[date] = { kind: 'iut', start: s, end: en };
    else days[date] = { kind: 'iut', start: d.start && d.start < s ? d.start : s, end: d.end && d.end > en ? d.end : en };
  }
  return { fileName, importedAt: new Date().toISOString(), from, to, eventCount: events.length, days };
}
