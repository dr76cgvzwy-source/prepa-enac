(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Paris';
import { describe, expect, it } from 'vitest';
import { buildCalendar, parseIcs } from './ics';
import {
  allocatePersonal, buildToday, resetUntouchedToday, carryOver, dayInfo, examConflicts, keyDates, phaseOf, planDay, previewDays,
  runDaysOfWeek, slotFor, toeicExamDays, type PlannerContext,
} from './planner';
import { type PlanningData } from './planTypes';
import { applyProfile, parseProfile, type ProfileFile } from './profile';
import { buildReminderIcs, reminderEvents } from './reminders';
import { defaultPilotestCategories, initialData, normalizeData } from './store';

// Profil fictif (même format que le fichier profil importé dans Paramètres).
const PROFIL: ProfileFile['profil'] = {
  toeicTarget: 940,
  deadlines: [{ id: 'toeic', date: '2027-01-23' }, { id: 'depot-perso', date: '2027-01-22' }],
  planningSettings: {
    companyName: 'Atelier', workEnd: '16:30', commuteWork: 40, commuteIut: 20, eveningStart: '21:00', eveningEnd: '22:30',
    weekdayMinutes: 90, saturdayMinutes: 180, restDays: [0], runsPerWeek: 3, runMinutes: 40, blankDays: 'entreprise',
  },
  exceptions: [
    { id: 'conges', from: '2027-01-04', to: '2027-01-08', label: 'Congés', mode: 'libre' },
    { id: 'ski', from: '2027-02-08', to: '2027-02-14', label: 'Ski', mode: 'aucun' },
  ],
  personalTasks: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: `Dossier ${id}`, minutes: 30, due: '2027-01-22' })),
  pistes: { presentation: 'Parcours fictif.' },
};
const PROFILED = applyProfile(initialData(), PROFIL);
const DEADLINES = PROFILED.settings.deadlines;
const defaultPlanning = () => structuredClone(PROFILED.planning);

// Calendrier fictif au format de l'export IUT (heures UTC, journées « Entreprise »).
const ev = (start: string, end: string, summary: string) =>
  `BEGIN:VEVENT\r\nDTSTART:${start}\r\nDTEND:${end}\r\nSUMMARY:${summary}\r\nDESCRIPTION:Filières : test\\, groupe\r\nUID:${start}@test\r\nEND:VEVENT`;
const ICS = [
  'BEGIN:VCALENDAR',
  ev('20270104T061500Z', '20270104T151500Z', 'Entreprise'), // lundi 4 janvier (congés)
  ev('20270111T061500Z', '20270111T151500Z', 'Entreprise'), // lundi 11
  ev('20270112T061500Z', '20270112T151500Z', 'Entreprise'),
  ev('20270113T061500Z', '20270113T151500Z', 'Entreprise'),
  ev('20270114T061500Z', '20270114T151500Z', 'Entreprise'),
  ev('20270115T061500Z', '20270115T151500Z', 'Entreprise'),
  ev('20270125T071500Z', '20270125T091500Z', 'Maths'), // lundi 25 : 08:15–10:15
  ev('20270125T130000Z', '20270125T164500Z', 'Physique'), // … jusqu'à 17:45
  ev('20270126T071500Z', '20270126T114500Z', 'Anglais'),
  'BEGIN:VEVENT\nDTSTART:20270127T080000Z\nDTEND:20270127T090000Z\nRRULE:FREQ=WEEKLY\nSUMMARY:Répétitif\nEND:VEVENT',
  ev('20270519T061500Z', '20270519T160000Z', 'Projet'), // Psy 1 un jour de cours
  'END:VCALENDAR',
].join('\r\n');

function ctx(over: Partial<PlanningData> = {}, today = '2027-01-11'): PlannerContext {
  const parsed = parseIcs(ICS);
  const planning = { ...defaultPlanning(), calendar: buildCalendar(parsed.events, 'test.ics', 'Entreprise'), ...over };
  return {
    planning, deadlines: DEADLINES, pilotestCategories: defaultPilotestCategories(), pilotestSessions: [],
    toeicPartOrder: [5, 7, 3, 2, 6, 4, 1], toeicDue: 4, today,
  };
}

describe('import .ics', () => {
  it('lit les heures UTC en heure de Paris et résume chaque jour', () => {
    const r = parseIcs(ICS);
    expect(r.recurring).toBe(1);
    const cal = buildCalendar(r.events, 'test.ics', 'Entreprise');
    expect(cal.days['2027-01-11']).toEqual({ kind: 'entreprise' });
    expect(cal.days['2027-01-25']).toEqual({ kind: 'iut', start: '08:15', end: '17:45' });
    expect(cal.days['2027-01-26']).toEqual({ kind: 'iut', start: '08:15', end: '12:45' });
    expect(cal.from).toBe('2027-01-04');
    expect(cal.to).toBe('2027-05-19');
    expect(JSON.stringify(cal)).not.toContain('Maths'); // aucun intitulé conservé
  });
});

describe('journées et créneaux', () => {
  it('journée en entreprise : arrivée 17:10, révisions de 21:00 à 22:30', () => {
    const c = ctx();
    const info = dayInfo('2027-01-12', c.planning);
    expect(info.base).toBe('entreprise');
    expect(info.homeAt).toBe(17 * 60 + 10);
    const s = slotFor(info, c.planning.settings, false);
    expect(s.start).toBe(21 * 60);
    expect(s.minutes).toBe(90);
  });
  it('journée IUT jusqu’à 17:45 avec course : course en rentrant, révisions toujours à 21:00', () => {
    const c = ctx();
    const info = dayInfo('2027-01-25', c.planning);
    expect(info.homeAt).toBe(18 * 60 + 5);
    const s = slotFor(info, c.planning.settings, true);
    expect(s.runAt).toBe(18 * 60 + 25);
    expect(s.start).toBe(21 * 60);
    expect(s.minutes).toBe(90);
  });
  it('retour tardif : début décalé après course et dîner, fin à 22:30', () => {
    const c = ctx();
    c.planning.settings = { ...c.planning.settings, workEnd: '19:30' };
    const s = slotFor(dayInfo('2027-01-12', c.planning), c.planning.settings, false);
    expect(s.start).toBe(21 * 60 + 15); // 20:10 + 20 min de pause + 45 min de dîner
    expect(s.minutes).toBe(75);
  });
  it('sans heure de début : révisions dès le retour, dîner ensuite (ancien mode)', () => {
    const c = ctx();
    c.planning.settings = { ...c.planning.settings, eveningStart: '', eveningEnd: '21:30' };
    const s = slotFor(dayInfo('2027-01-25', c.planning), c.planning.settings, true);
    expect(s.start).toBe(19 * 60 + 20);
    expect(s.minutes).toBe(85); // 19:20 → 21:30, moins 45 min de dîner
  });
  it('semaine de ski : aucune révision, aucune course', () => {
    const c = ctx();
    for (let d = 8; d <= 14; d++) expect(dayInfo(`2027-02-${String(d).padStart(2, '0')}`, c.planning).slot).toBe('aucun');
    expect(dayInfo('2027-02-10', c.planning).label).toContain('Ski');
    expect(planDay('2027-02-10', c).tasks).toHaveLength(0);
    expect(runDaysOfWeek('2027-02-08', c.planning)).toEqual([]);
    expect(dayInfo('2027-02-15', c.planning).slot).toBe('soir');
  });
  it('dimanche repos, samedi matin 3 h, congés en journée libre', () => {
    const c = ctx();
    expect(dayInfo('2027-01-17', c.planning).slot).toBe('aucun');
    expect(dayInfo('2027-01-16', c.planning).maxMinutes).toBe(180);
    const conges = dayInfo('2027-01-05', c.planning);
    expect(conges.slot).toBe('matin');
    expect(conges.label).toContain('Congés');
  });
  it('jour de semaine sans événement dans le calendrier : signalé comme incertain', () => {
    const info = dayInfo('2027-01-20', ctx().planning);
    expect(info.uncertain).toBe(true);
    expect(info.base).toBe('entreprise');
  });
});

describe('course à pied', () => {
  it('3 séances bien réparties, jamais le dimanche', () => {
    const days = runDaysOfWeek('2027-01-11', ctx().planning);
    expect(days).toHaveLength(3);
    expect(days).not.toContain('2027-01-17');
    const idx = days.map((d) => new Date(d).getDay());
    expect(new Set(idx).size).toBe(3);
  });
  it('jours imposés respectés', () => {
    const c = ctx();
    c.planning.settings = { ...c.planning.settings, runDays: [2, 4, 6] };
    expect(runDaysOfWeek('2027-01-11', c.planning)).toEqual(['2027-01-12', '2027-01-14', '2027-01-16']);
  });
});

describe('phases et tâches', () => {
  it('phases calées sur les échéances (TOEIC le 23 janvier)', () => {
    const k = keyDates(DEADLINES);
    expect(k.toeic).toBe('2027-01-23');
    expect(phaseOf('2027-01-20', k)).toBe('toeic');
    expect(phaseOf('2027-01-23', k)).toBe('jour-toeic');
    expect(phaseOf('2027-01-26', k)).toBe('dossier');
    expect(phaseOf('2027-03-10', k)).toBe('psy1');
    expect(phaseOf('2027-05-20', k)).toBe('jour-psy1');
    expect(phaseOf('2027-06-01', k)).toBe('psy2');
    expect(phaseOf('2027-06-14', k)).toBe('jour-psy2');
  });
  it('les tâches tiennent dans le temps disponible', () => {
    const c = ctx();
    for (const d of ['2027-01-12', '2027-01-16', '2027-01-25', '2027-03-10', '2027-03-13', '2027-06-02']) {
      const p = planDay(d, c);
      const study = p.tasks.filter((t) => t.kind !== 'course').reduce((a, t) => a + t.minutes, 0);
      expect(study).toBeLessThanOrEqual(p.slot.minutes + 5);
      expect(study).toBeGreaterThan(0);
    }
  });
  it('TOEIC : examens blancs les deux derniers samedis, veille légère, rien le jour J', () => {
    const c = ctx({}, '2026-12-19');
    expect(toeicExamDays(c)).toEqual(['2027-01-16', '2027-01-09']);
    expect(planDay('2027-01-16', c).tasks.some((t) => t.title.includes('examen blanc'))).toBe(true);
    expect(planDay('2027-01-22', c).note).toContain('Veille');
    expect(planDay('2027-01-23', c).tasks.filter((t) => t.kind !== 'course')).toHaveLength(0);
  });
  it('Psy 1 : priorité aux catégories Pilotest faibles, oral et entretien présents', () => {
    const c = ctx();
    c.pilotestSessions = [
      { id: 'a', date: '2027-02-01', categoryId: 'calcul', score: 90, unit: '%' },
      { id: 'b', date: '2027-02-01', categoryId: 'logique', score: 88, unit: '%' },
      { id: 'c', date: '2027-02-01', categoryId: 'spatial', score: 92, unit: '%' },
      { id: 'd', date: '2027-02-01', categoryId: 'memoire', score: 40, unit: '%' },
      { id: 'e', date: '2027-02-01', categoryId: 'attention', score: 85, unit: '%' },
      { id: 'f', date: '2027-02-01', categoryId: 'psychomoteur', score: 87, unit: '%' },
    ];
    const week = previewDays(['2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13'], c);
    const titles = [...week.values()].flatMap((p) => p.tasks.map((t) => t.title));
    const memoire = titles.filter((t) => t.includes('Mémoire')).length;
    const calcul = titles.filter((t) => t.includes('Calcul')).length;
    expect(memoire).toBeGreaterThan(calcul);
    expect(titles.some((t) => t.startsWith('Oral d’anglais'))).toBe(true);
    expect(titles.some((t) => t.startsWith('Entretien Psy 2'))).toBe(true);
  });
  it('tâches du dossier réparties avant le 22 janvier', () => {
    const c = ctx({}, '2026-12-19');
    const alloc = allocatePersonal(c, c.today, new Set());
    const all = [...alloc.entries()];
    expect(all.flatMap(([, l]) => l)).toHaveLength(5);
    for (const [d] of all) expect(d <= '2027-01-22').toBe(true);
  });
});

describe('report des tâches non faites', () => {
  it('reprend les tâches non cochées de la veille, une seule fois', () => {
    const c = ctx({}, '2027-01-12');
    const yesterday = buildToday({ ...c, today: '2027-01-11' }).day;
    yesterday.tasks = yesterday.tasks.map((t, i) => ({ ...t, done: i === 0 }));
    c.planning = { ...c.planning, days: { [yesterday.date]: yesterday } };
    const { tasks, from } = carryOver('2027-01-12', c);
    expect(tasks.length).toBeGreaterThan(0);
    expect(tasks.every((t) => t.carriedFrom === '2027-01-11' && !t.done)).toBe(true);
    expect(from?.date).toBe('2027-01-11');
    const today = buildToday(c).day;
    expect(today.tasks.filter((t) => t.carriedFrom).length).toBe(tasks.length);
    // déjà reportées : pas de second report
    const marked = { ...yesterday, tasks: yesterday.tasks.map((t) => ({ ...t, carried: true })) };
    c.planning = { ...c.planning, days: { [yesterday.date]: marked } };
    expect(carryOver('2027-01-12', c).tasks).toHaveLength(0);
  });
  it('import de profil : liste du jour non cochée recalculée, reports rendus', () => {
    const c = ctx({}, '2027-01-12');
    const y = buildToday({ ...c, today: '2027-01-11' }).day;
    c.planning = { ...c.planning, days: { [y.date]: y } };
    const { day, carriedFrom } = buildToday(c);
    const marked = { ...y, tasks: y.tasks.map((t) => ({ ...t, carried: carriedFrom?.ids.includes(t.id) })) };
    const p = { ...c.planning, days: { [y.date]: marked, [day.date]: day } };
    const r = resetUntouchedToday(p, '2027-01-12');
    expect(r.days['2027-01-12']).toBeUndefined();
    expect(r.days['2027-01-11'].tasks.some((t) => t.carried)).toBe(false);
    const touched = { ...p, days: { ...p.days, '2027-01-12': { ...day, tasks: day.tasks.map((t, i) => ({ ...t, done: i === 0 })) } } };
    expect(resetUntouchedToday(touched, '2027-01-12').days['2027-01-12']).toBeDefined(); // déjà commencée : gardée
  });
  it('une activité reportée n’est pas proposée une seconde fois le même jour', () => {
    const c = ctx({}, '2027-01-12');
    const fresh = planDay('2027-01-12', c).tasks.filter((t) => t.kind !== 'course');
    const key = fresh[0].id.slice('2027-01-12:'.length);
    const carried = { ...fresh[0], id: `2027-01-12:report:2027-01-11:${key}`, carriedFrom: '2027-01-11' };
    const tasks = planDay('2027-01-12', c, { carried: [carried] }).tasks;
    expect(tasks.filter((t) => t.id.endsWith(`:${key}`))).toHaveLength(1);
  });
});

describe('alertes et migration', () => {
  it('Psy 1 un jour de cours : alerte', () => {
    const w = examConflicts(ctx());
    expect(w.some((x) => x.date === '2027-05-19')).toBe(true);
  });
  it('migration schéma 1 : planning et oral ajoutés, schéma courant', () => {
    const old = normalizeData({ schema: 1, attempts: [], sessions: [] } as never);
    expect(old.schema).toBe(4);
    expect(old.planning.settings.workEnd).toBe('17:00');
    expect(old.profile.pistes).toEqual({});
  });
  it('migration v3 → v4 : réglages inconnus retirés, réglages déjà donnés confirmés', () => {
    const old = { ...initialData().planning.settings, ancienReglage: '16:30', eveningStart: '21:00' } as Record<string, unknown>;
    delete old.confirmed;
    delete old.workEnd;
    const m = normalizeData({ ...initialData(), schema: 3, planning: { ...initialData().planning, settings: old as never } } as never);
    expect('ancienReglage' in m.planning.settings).toBe(false);
    expect(m.planning.settings.workEnd).toBe('17:00');
    expect(m.planning.settings.confirmed).toContain('eveningStart');
    expect(m.planning.settings.confirmed).not.toContain('dinner'); // valeur proposée, toujours à vérifier
    expect(m.planning.settings.confirmed).not.toContain('workEnd');
  });
  it('profil : complète sans effacer ni dupliquer, réglages confirmés', () => {
    const base = { ...initialData(), sessions: [{ id: 's1' }] as never };
    const once = applyProfile(base, PROFIL);
    const twice = applyProfile(once, PROFIL);
    expect(twice.sessions).toHaveLength(1);
    expect(twice.planning.exceptions).toHaveLength(2);
    expect(twice.planning.personalTasks).toHaveLength(5);
    expect(twice.settings.deadlines.find((d) => d.id === 'toeic')?.date).toBe('2027-01-23');
    expect(twice.settings.toeicTarget).toBe(940);
    expect(twice.profile.pistes.presentation).toBe('Parcours fictif.');
    expect(twice.planning.settings.confirmed).toContain('workEnd');
    expect(twice.planning.settings.confirmed).not.toContain('dinner');
  });
  it('sans profil (installation neuve) : planning calculé sans date de TOEIC', () => {
    const d = initialData();
    const c = { planning: d.planning, deadlines: d.settings.deadlines, pilotestCategories: d.pilotest.categories, pilotestSessions: [], toeicPartOrder: [5, 7, 3, 2, 6, 4, 1] as never, toeicDue: 0, today: '2027-01-11' };
    const p = planDay('2027-01-11', c);
    expect(p.tasks.length).toBeGreaterThan(0);
    expect(p.tasks.every((t) => t.minutes > 0)).toBe(true);
    expect(previewDays(['2027-01-12', '2027-03-01'], c)).toHaveLength(2);
  });
  it('profil : fichier invalide refusé avec un message clair', () => {
    expect(() => parseProfile('pas du json')).toThrow(/JSON/);
    expect(() => parseProfile(JSON.stringify({ app: 'prepa-enac', format: 'sauvegarde' }))).toThrow(/profil/);
    expect(parseProfile(JSON.stringify({ app: 'prepa-enac', format: 'profil', version: 1, profil: PROFIL })).toeicTarget).toBe(940);
  });
});

describe('rappels (.ics)', () => {
  it('séances du soir à 21:00, courses, rien pendant le ski, alerte et lignes de 75 octets', () => {
    const c = ctx({}, '2027-02-01');
    const ev = reminderEvents(c, { from: '2027-02-01', days: 14, runs: true, alertBefore: 10 });
    const rev = ev.filter((e) => e.uid.includes('revisions'));
    expect(rev.find((e) => e.date === '2027-02-02')?.start).toBe('21:00');
    expect(rev.find((e) => e.date === '2027-02-06')?.start).toBe('09:00'); // samedi matin
    expect(ev.some((e) => e.date >= '2027-02-07' && e.date <= '2027-02-14')).toBe(false); // dimanche + ski
    expect(ev.some((e) => e.uid.includes('course'))).toBe(true);
    expect(ev.filter((e) => e.uid.includes('course')).every((e) => e.start < '21:00')).toBe(true);
    const ics = buildReminderIcs(ev, 10, new Date('2027-01-31T10:00:00Z'));
    expect(ics).toContain('DTSTART:20270202T210000');
    expect(ics).toContain('TRIGGER:-PT10M');
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(ev.length);
    const sans = reminderEvents(c, { from: '2027-02-01', days: 7, runs: false, alertBefore: 0 });
    expect(sans.some((e) => e.uid.includes('course'))).toBe(false);
  });
});
