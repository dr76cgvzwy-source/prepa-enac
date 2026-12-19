// Conversion approximative « bonnes réponses → score TOEIC ».
// ETS ne publie pas de table officielle : la conversion varie d'une session à l'autre.
// Ces points de repère reprennent l'ordre de grandeur des tables d'entraînement courantes.
// Le Listening est un peu plus « généreux » que le Reading, comme au vrai test.

type Table = [number, number][]; // [bonnes réponses sur 100, score]

export const LISTENING_TABLE: Table = [
  [0, 5], [10, 30], [20, 80], [30, 135], [40, 190], [50, 245], [60, 300],
  [70, 350], [80, 400], [85, 430], [90, 460], [95, 490], [97, 495], [100, 495],
];
export const READING_TABLE: Table = [
  [0, 5], [10, 20], [20, 60], [30, 110], [40, 165], [50, 220], [60, 275],
  [70, 330], [80, 385], [85, 415], [90, 445], [95, 475], [98, 495], [100, 495],
];

function interpolate(table: Table, raw: number): number {
  const x = Math.max(0, Math.min(100, raw));
  for (let i = 1; i < table.length; i++) {
    const [x0, y0] = table[i - 1];
    const [x1, y1] = table[i];
    if (x <= x1) return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
  }
  return table[table.length - 1][1];
}

const round5 = (n: number) => Math.round(n / 5) * 5;

/** Score estimé d'une section (5 à 495) à partir du nombre de bonnes réponses. */
export function estimateSection(section: 'L' | 'R', correct: number, total: number): number | undefined {
  if (!total) return undefined;
  const raw = (100 * correct) / total; // ramené sur 100 questions
  return round5(interpolate(section === 'L' ? LISTENING_TABLE : READING_TABLE, raw));
}

/** Pourcentage de bonnes réponses (identique dans les deux sections) nécessaire pour atteindre l'objectif. */
export function percentNeededFor(target: number): number {
  for (let p = 0; p <= 100; p++) {
    if (round5(interpolate(LISTENING_TABLE, p)) + round5(interpolate(READING_TABLE, p)) >= target) return p;
  }
  return 100;
}

/** Bonnes réponses nécessaires dans une section (sur 100) pour un score de section donné. */
export function rawNeededFor(section: 'L' | 'R', score: number): number {
  for (let raw = 0; raw <= 100; raw++) {
    if (round5(interpolate(section === 'L' ? LISTENING_TABLE : READING_TABLE, raw)) >= score) return raw;
  }
  return 100;
}

/** Fiabilité indicative de l'estimation selon le nombre de questions. */
export function reliabilityLabel(total: number): string {
  if (total >= 150) return 'fiable (examen complet)';
  if (total >= 40) return 'indicative';
  return 'très approximative (peu de questions)';
}
