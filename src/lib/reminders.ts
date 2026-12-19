// Rappels : fichier .ics des séances prévues, avec alerte, à ajouter au calendrier du téléphone.
// Le fichier est créé sur l'appareil ; rien n'est envoyé en ligne.
import { addDays } from './dates';
import { fromMin, PHASE_LABELS, previewDays, toMin, type PlannerContext } from './planner';

export interface ReminderOptions {
  from: string; // premier jour (AAAA-MM-JJ)
  days: number;
  runs: boolean; // ajouter les courses à pied
  alertBefore: number; // minutes avant le début (0 = à l'heure)
}

export interface ReminderEvent {
  date: string;
  start: string; // HH:MM
  minutes: number;
  title: string;
  description: string;
  uid: string;
}

/** Séances prévues (révisions, et courses si demandé) sur la période. */
export function reminderEvents(ctx: PlannerContext, o: ReminderOptions): ReminderEvent[] {
  const dates = Array.from({ length: o.days }, (_, i) => addDays(o.from, i));
  const plans = previewDays(dates, ctx);
  const out: ReminderEvent[] = [];
  for (const date of dates) {
    const plan = plans.get(date)!;
    const frozen = ctx.planning.days[date];
    const tasks = (frozen?.tasks ?? plan.tasks).filter((t) => !t.done && !t.skipped);
    const study = tasks.filter((t) => t.kind !== 'course');
    const minutes = study.reduce((a, t) => a + t.minutes, 0);
    if (study.length && plan.slot.start !== undefined) {
      out.push({
        date,
        start: fromMin(plan.slot.start),
        minutes,
        title: `Révisions ENAC (${minutes} min)`,
        description: [`${PHASE_LABELS[plan.phase]}.`, ...study.map((t) => `- ${t.title} (${t.minutes} min)`), 'Liste à jour dans l’appli Prépa ENAC.'].join('\n'),
        uid: `${date}-revisions@prepa-enac`,
      });
    }
    const run = tasks.find((t) => t.kind === 'course');
    if (o.runs && run && plan.slot.runAt !== undefined) {
      out.push({ date, start: fromMin(plan.slot.runAt), minutes: run.minutes, title: run.title, description: 'Prévu par le planning Prépa ENAC.', uid: `${date}-course@prepa-enac` });
    }
  }
  return out;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const enc = new TextEncoder();
/** Lignes de 75 octets au plus (RFC 5545), sans couper un caractère accentué. */
const fold = (line: string) => {
  const parts: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > 74) {
      parts.push(cur);
      cur = ' ';
      bytes = 1;
    }
    cur += ch;
    bytes += n;
  }
  parts.push(cur);
  return parts.join('\r\n');
};
const stamp = (date: string, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;

/** Fichier iCalendar (heures locales « flottantes » : l'heure de l'appareil). */
export function buildReminderIcs(events: ReminderEvent[], alertBefore: number, now = new Date()): string {
  const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Prepa ENAC//Rappels//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Prépa ENAC'];
  for (const e of events) {
    const end = toMin(e.start) + e.minutes;
    const endDate = end >= 1440 ? addDays(e.date, 1) : e.date;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${stamp(e.date, e.start)}`,
      `DTEND:${stamp(endDate, fromMin(end))}`,
      `SUMMARY:${esc(e.title)}`,
      `DESCRIPTION:${esc(e.description)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(e.title)}`,
      `TRIGGER:-PT${Math.max(0, Math.round(alertBefore))}M`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
