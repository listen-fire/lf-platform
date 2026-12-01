import type { StepFacts } from '@listen-fire/bpmn';

/**
 * What the server hands every mount of the diagram: the BPMN file drawn from
 * the checked program, and a fact sheet per drawn step keyed by its element
 * id. The browser only shows these; it never reads the program.
 */

export type DiagramValidity = 'valid' | 'unverified' | 'invalid';

export interface DiagramProblem {
  code: string;
  message: string;
  severity: 'error' | 'warning' | 'info';
  span: { start: { line: number; col: number }; end: { line: number; col: number } };
}

export interface DiagramView {
  movement: { id: string; name: string; validity: DiagramValidity };
  xml: string;
  steps: StepFacts[];
  rendererVersion: string;
}

/** `unreadable`: the program has an error, so nothing is drawn. `pinned`: it
 *  is written in a language release this renderer does not read, and is drawn
 *  once it is upgraded. */
export type DiagramResult =
  | { ok: true; view: DiagramView }
  | { ok: false; reason: 'unreadable' | 'pinned'; movement: { id: string; name: string }; problems: DiagramProblem[] };

export type { StepFacts };
