/**
 * What the recogniser has heard so far, word by word. It rewrites its last sentence as it hears more, so each pass is
 * matched with the one before: a word that stays keeps its id (and its place on the screen), and a settled word that
 * turned into another remembers what it was, which is offered later if the new one is wrong.
 */
export interface Heard {
  id: number;
  text: string;
  /** what else was heard here, the latest first */
  alts: string[];
}
/** The recogniser's own words; `join` means no space before it. */
export interface RawWord {
  text: string;
  join?: boolean;
}
export type SpeechEvent =
  | { type: 'commit'; words: RawWord[] }
  | { type: 'replace'; words: RawWord[] }
  | { type: 'partial'; open: RawWord[]; tail: RawWord[] }
  | { type: 'eou' };

/** A word without the punctuation around it, for comparing. */
export const bare = (t: string) => t.replace(/^[«"(]+|[.،؛:؟?!…»")]+$/g, '');
/** The punctuation a word ends with. */
export const ending = (t: string) => t.slice(t.length - (t.length - t.replace(/[.،؛:؟?!…»")]+$/, '').length));

/** The recogniser's words as whole written words: pieces joined, its «…» for "goes on" left out. */
export function whole(raw: RawWord[]): string[] {
  const out: string[] = [];
  for (const w of raw) {
    const t = w.text.replace(/(\.{3}|…)$/, '').trim();
    if (!t) continue;
    if (w.join && out.length) out[out.length - 1] += t;
    else out.push(t);
  }
  return out;
}

/** Pairs (i in a, j in b) of the longest run of words both have, in order. */
function common(a: string[], b: string[]): [number, number][] {
  const n = a.length,
    m = b.length,
    len = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i] === b[j]) out.push([i++, j++]);
    else if (len[i + 1][j] >= len[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/** A word growing as it is spoken («دل»، «دلم») is one word on its way, not two readings of it. */
const grown = (a: string, b: string) => a.startsWith(b) || b.startsWith(a);

export class Transcript {
  words: Heard[] = [];
  /** how many of the words, from the first, are final */
  settled = 0;
  private next = 0;

  hear(events: SpeechEvent[]): void {
    let final: string[] = [],
      open: string[] | null = null;
    for (const e of events) {
      if (e.type === 'commit') {
        final.push(...whole(e.words));
        open = [];
      } else if (e.type === 'replace') {
        this.settled = 0;
        final = whole(e.words);
        open = [];
      } else if (e.type === 'partial') {
        open = whole(e.open);
        const tail = whole(e.tail);
        // the word at the border is often in both parts
        if (tail.length && open.length && bare(tail[0]) === bare(open[open.length - 1])) open.pop();
        open.push(...tail);
      }
    }
    if (open === null) return;
    this.match([...final, ...open]);
    this.settled += final.length;
  }

  /** The words after the final ones become `now`, each keeping its id where it is the same word. */
  private match(now: string[]) {
    const was = this.words.slice(this.settled),
      out: Heard[] = [],
      pairs: [number, number][] = [
        ...common(
          was.map((w) => bare(w.text)),
          now.map(bare),
        ),
        [was.length, now.length],
      ];
    let i = 0,
      j = 0;
    for (const [pi, pj] of pairs) {
      // between two words that stayed: the ones that changed take the place of the old ones, in order
      for (; j < pj; i++, j++) {
        const old = i < pi ? was[i] : undefined;
        if (!old) out.push({ id: this.next++, text: now[j], alts: [] });
        else {
          const from = bare(old.text),
            to = bare(now[j]),
            // the last word of a pass was still being heard; only a word that had others after it was a reading
            alts = i < was.length - 1 && !grown(from, to) ? [from, ...old.alts] : old.alts;
          out.push({ id: old.id, text: now[j], alts: [...new Set(alts)].filter((a) => a !== to) });
        }
      }
      i = pi;
      if (pj < now.length) out.push({ ...was[pi], text: now[pj] });
      i++;
      j = pj + 1;
    }
    this.words = [...this.words.slice(0, this.settled), ...out];
  }

  get text(): string {
    return this.words.map((w) => w.text).join(' ');
  }
}

/** Takes another reading of a word, keeping its punctuation; what it was becomes the other reading. */
export function swapReading(w: Heard, alt: string): void {
  const was = bare(w.text);
  w.text = alt + ending(w.text);
  w.alts = [was, ...w.alts.filter((a) => a !== alt)];
}

/** What is spoken goes on from what was written: on the same line, one space between. */
export const joined = (before: string, said: string) => (!before || /\s$/.test(before) || !said ? '' : ' ');
