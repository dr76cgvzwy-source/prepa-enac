import type { ReactNode } from 'react';
import type { Item, Question } from '../data/types';
import { LETTERS, PART_LABELS } from '../data/types';
import { parseCode } from '../lib/speech';

const SPEAKER: Record<string, string> = { M: 'Homme', W: 'Femme' };
const ACC: Record<string, string> = { US: 'US', GB: 'UK', AU: 'AUS', CA: 'CAN' };

export function speakerLabel(code: string) {
  const p = parseCode(code);
  return `${SPEAKER[p.gender]}${p.rank > 1 ? ' ' + p.rank : ''} (${ACC[p.accent]})`;
}

/** Transcription de ce qui est entendu (affichée après la réponse en entraînement, et dans la correction). */
export function Transcript({ item }: { item: Item }) {
  if (item.part === 1) {
    return (
      <div className="transcript">
        {item.questions[0].options.map((o, i) => <p key={i}><b>{LETTERS[i]}.</b> {o}</p>)}
      </div>
    );
  }
  if (item.part === 2) {
    const q = item.questions[0];
    return (
      <div className="transcript">
        <p><b>{speakerLabel(item.voices?.[0] ?? 'W-US')} :</b> {q.prompt}</p>
        {q.options.map((o, i) => <p key={i}><b>{LETTERS[i]}.</b> {o}</p>)}
      </div>
    );
  }
  return (
    <div className="transcript">
      {(item.audio ?? []).map((l, i) => <p key={i}><b>{speakerLabel(l.v)} :</b> {l.t}</p>)}
    </div>
  );
}

export function Scene({ item }: { item: Item }) {
  return (
    <div className="scene">
      <span className="icon" aria-hidden>📷</span>
      <div>
        <div className="small muted">Photo (décrite en français pour ne pas donner le vocabulaire anglais)</div>
        <div>{item.scene}</div>
      </div>
    </div>
  );
}

export function GraphicView({ item }: { item: Item }) {
  if (!item.graphic) return null;
  const [head, ...rows] = item.graphic.rows;
  return (
    <div className="graphic table-wrap" style={{ marginBottom: '0.8rem' }}>
      <table>
        {item.graphic.title && <caption>{item.graphic.title}</caption>}
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Documents à lire (parties 6 et 7). En partie 6, les blancs {{n}} affichent le numéro de la question. */
export function Passages({ item, numbers, currentQ }: { item: Item; numbers?: number[]; currentQ?: number }) {
  return (
    <>
      {(item.passages ?? []).map((p, i) => (
        <div className="passage" key={i}>
          {(p.title || p.kind) && (
            <div className="p-title">
              {p.kind && <span className="badge">{p.kind}</span>}
              {p.title && <span>{p.title}</span>}
            </div>
          )}
          {item.part === 6 ? renderBlanks(p.text, numbers, currentQ) : p.text}
        </div>
      ))}
    </>
  );
}

function renderBlanks(text: string, numbers?: number[], currentQ?: number): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\{\{(\d)\}\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push(text.slice(last, m.index));
    const k = Number(m[1]) - 1;
    out.push(
      <span key={m.index} className={`blank ${currentQ === k ? 'current' : ''}`}>
        {numbers?.[k] || k + 1}
      </span>,
    );
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

export function partInstruction(item: Item): string {
  switch (item.part) {
    case 1: return 'Écoutez les 4 phrases et choisissez celle qui décrit le mieux la photo. Les phrases ne sont pas écrites.';
    case 2: return 'Écoutez la question ou la phrase, puis les 3 réponses. Choisissez la réponse la plus logique. Rien n’est écrit.';
    case 3: return 'Écoutez la conversation, puis répondez aux questions (vous pouvez les lire pendant l’écoute).';
    case 4: return 'Écoutez l’exposé, puis répondez aux questions (vous pouvez les lire pendant l’écoute).';
    case 5: return 'Choisissez le mot ou l’expression qui complète la phrase.';
    case 6: return 'Choisissez ce qui complète chaque blanc du texte (mot, expression ou phrase entière).';
    case 7: return 'Lisez le ou les documents et répondez aux questions.';
  }
}

export const partTitle = (item: Item) => PART_LABELS[item.part];

interface QuestionBlockProps {
  item: Item;
  q: Question;
  number: number;
  chosen?: number;
  onChoose?: (i: number) => void;
  /** Affiche la correction (bonne réponse + explication). */
  reveal?: boolean;
  /** Parties 1 et 2 avant correction : options non écrites (seules les lettres). */
  lettersOnly?: boolean;
}

export function QuestionBlock({ item, q, number, chosen, onChoose, reveal, lettersOnly }: QuestionBlockProps) {
  const showText = !lettersOnly || reveal;
  const prompt = item.part === 2 ? (reveal ? q.prompt : undefined) : item.part === 6 ? undefined : q.prompt;
  const ok = chosen === q.answer;
  return (
    <div className="question">
      <div className="prompt">
        <span className="muted">{number}. </span>
        {item.part === 6 && <span className="muted">Blanc n° {number}</span>}
        {item.part === 1 && !reveal && <span className="muted">Quelle phrase décrit la photo ?</span>}
        {item.part === 2 && !reveal && <span className="muted">Quelle est la meilleure réponse ?</span>}
        {prompt}
      </div>
      <div className={showText ? 'options' : 'letters-only'}>
        {q.options.map((o, i) => {
          let cls = 'option';
          if (reveal) {
            if (i === q.answer) cls += ' correct';
            else if (i === chosen) cls += ' wrong';
          } else if (i === chosen) cls += ' chosen';
          return (
            <button key={i} className={cls} disabled={!onChoose || reveal} onClick={() => onChoose?.(i)}
              aria-pressed={i === chosen} aria-label={`Réponse ${LETTERS[i]}${showText ? ' : ' + o : ''}`}>
              <span className="letter">{LETTERS[i]}</span>
              {showText && <span>{o}</span>}
            </button>
          );
        })}
      </div>
      {reveal && (
        <div className={`explain ${ok ? 'ok' : 'ko'}`}>
          <b>{chosen === undefined || chosen < 0 ? 'Pas de réponse.' : ok ? 'Bonne réponse.' : `Faux : la bonne réponse est ${LETTERS[q.answer]}.`}</b>{' '}
          {q.explanation}
          {q.focus && <div className="small muted" style={{ marginTop: 4 }}>Point travaillé : {q.focus}</div>}
        </div>
      )}
    </div>
  );
}
