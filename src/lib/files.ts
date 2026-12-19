// Export / import des données (JSON et CSV). Tout reste sur l'ordinateur.
import { normalizeData, type DataState } from './store';
import { todayStr } from './dates';

export function downloadText(filename: string, content: string, mime = 'text/plain') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportJSON(data: DataState) {
  const payload = { app: 'prepa-enac', format: 1, exportedAt: new Date().toISOString(), data };
  downloadText(`prepa-enac-sauvegarde-${todayStr()}.json`, JSON.stringify(payload, null, 1), 'application/json');
}

/** Lit un fichier de sauvegarde. Lève une erreur en français si le fichier ne convient pas. */
export function parseBackup(text: string): DataState {
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error('Ce fichier n’est pas un fichier JSON valide.');
  }
  const o = obj as { app?: string; data?: Partial<DataState> };
  if (o?.app !== 'prepa-enac' || !o.data) throw new Error('Ce fichier n’est pas une sauvegarde de cette appli.');
  const d = o.data;
  if (!Array.isArray(d.attempts) || !Array.isArray(d.sessions)) throw new Error('Sauvegarde incomplète ou abîmée.');
  return normalizeData(d);
}

export function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file, 'utf-8');
  });
}

// ---------- CSV (séparateur « ; », lisible par Excel en français) ----------

const esc = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCSV(header: string[], rows: unknown[][]): string {
  return '\uFEFF' + [header, ...rows].map((r) => r.map(esc).join(';')).join('\r\n');
}

export function parseCSV(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, '');
  const firstLine = t.split(/\r?\n/)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

/** Nombre écrit à la française ou à l'anglaise (« 12,5 » ou « 12.5 »). */
export function parseNum(s: string | undefined): number | undefined {
  if (s === undefined) return undefined;
  const t = s.trim().replace(/\s/g, '').replace('%', '').replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** Date JJ/MM/AAAA ou AAAA-MM-JJ → AAAA-MM-JJ */
export function parseDateInput(s: string): string | undefined {
  const t = s.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(t);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return undefined;
}
