// A program imports a credential by name (`import { alice_hubspot } from
// credentials`), so a name a person gives one is held to the language's bare
// identifier rule: it imports as written, never needing backticks.

const IMPORTABLE = /^[a-z][a-z0-9_]*$/;

export function isImportableName(name: string): boolean {
  return IMPORTABLE.test(name);
}

export function notImportableMessage(name: string): string {
  return `"${name}" is not a credential name a movement can import: use ASCII lower case, a letter, then letters, digits or underscores (e.g. alice_hubspot).`;
}

/** A name a program can import, made from words a person reads: "Google
 *  Drive" becomes google_drive, "Listen-Fire Valuations" listen_fire_valuations. */
export function importableNameFrom(words: string): string {
  const joined = words
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return /^[a-z]/.test(joined) ? joined : `credential_${joined}`.replace(/_+$/, '');
}
