import { DB } from '../state/store';

/** What the person asked to be called: on their account, or only here while they have none. Empty if they didn't say. */
export const calledName = (): string => (DB.account ? DB.account.name || DB.callMe : DB.callMe) || '';

/**
 * A sentence said to them by name: «یحیی، امروز آروم بودی». Without a name the sentence stands as it is. The name is used
 * once on the home page, once as a story begins and once on the month; anywhere else it would sound like a salesman.
 */
export const hey = (text: string, dress: (name: string) => string = (n) => n): string => {
  const n = calledName();
  return n ? `${dress(n)}، ${text}` : text;
};
