export type ChapterId = 'overview' | 'manifest' | 'invoke' | 'serving' | 'installing';

export interface Chapter {
  id: ChapterId;
  title: string;
  /** Full chapter body, consumer-neutral: the same text serves an agent's
   *  reference tool and the Library reader. */
  content: string;
}

export interface IntentEntry {
  intent: string;
  chapter: ChapterId;
  section?: string;
}

export interface Handbook {
  preface: string;
  conventions: string;
  intentIndex: IntentEntry[];
  chapters: Record<ChapterId, Chapter>;
}
