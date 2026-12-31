/** One end of the capsule: what it says, what it does, and anything else the button carries. */
interface Piece {
  label: string;
  act: string;
  attrs?: string;
}

/**
 * The foot of every step: both ways on in one glass capsule, the shape of the bottom nav. The quiet one («save it»,
 * «help me») is a word on the right, and going on is the lit piece on the left. The capsule and its two pieces
 * keep one size and place from the first word to the saved screen, so only the words in them change.
 */
export function duo(quiet: Piece, main?: Piece): string {
  const piece = (p: Piece, cls: string) =>
    `<button class="${cls}" data-act="${p.act}" ${p.attrs ?? ''}><span>${p.label}</span></button>`;
  return `<div class="duo">${piece(quiet, 'quiet')}${main ? piece(main, 'primary') : ''}</div>`;
}

/** The same capsule where there is only one way on: the lit piece fills it. */
export const solo = ({ label, act, attrs = '' }: Piece): string =>
  `<div class="duo"><button class="primary" data-act="${act}" ${attrs}><span>${label}</span></button></div>`;
