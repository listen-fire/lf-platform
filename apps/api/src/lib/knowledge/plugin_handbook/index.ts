// The plugin-authoring handbook: how to build a plugin module, a server that
// answers `manifest` and `invokePlugin` so an automation can call its
// functions. Same shape and registry pattern as the adapter handbook.

import type { Handbook, ChapterId, Chapter, IntentEntry } from './types';

import { overview } from './chapters/overview';
import { manifest } from './chapters/manifest';
import { invoke } from './chapters/invoke';
import { serving } from './chapters/serving';
import { installing } from './chapters/installing';

const PREFACE = `## Building a plugin

A plugin is a function an automation calls: reshape a value, look something
up, make a file. You host it as a small HTTPS server. Your team installs it
from the Plugins page by pasting its address and secret, and automations
import it by package name. These chapters cover what a plugin module is, the
manifest it answers, the call it receives, serving it, and installing and
calling it on the hosted platform.`;

const CONVENTIONS = `## Conventions (always in play)

- One HTTPS endpoint answers every method; the method name is in the request
  body.
- Results and application errors both return HTTP 200; an envelope's \`ok\`
  flag says which. Reserve non-200 for transport faults (401, 400).
- A plugin module lists only \`manifest\` and \`invokePlugin\` in \`methods\`.
- The secret is entered at install and never lives in the manifest.`;

const INTENT_INDEX: IntentEntry[] = [
  { intent: 'Understand what a plugin module is and when to write one', chapter: 'overview' },
  { intent: 'Write the manifest a plugin server answers', chapter: 'manifest' },
  { intent: 'Describe a plugin\'s arguments, types and output so the checker reads calls', chapter: 'manifest' },
  { intent: 'Handle an invokePlugin call and answer it', chapter: 'invoke' },
  { intent: 'Return a file, a record list, a warning or a cost from a plugin', chapter: 'invoke' },
  { intent: 'Serve a plugin publicly with module-kit', chapter: 'serving' },
  { intent: 'Install a plugin from the Plugins page', chapter: 'installing' },
  { intent: 'Call an installed plugin from an automation', chapter: 'installing' },
  { intent: 'Know timeouts, caching, and what refresh or removal does to automations', chapter: 'installing' },
];

const CHAPTERS: Record<ChapterId, Chapter> = {
  overview,
  manifest,
  invoke,
  serving,
  installing,
};

export const pluginHandbook: Handbook = {
  preface: PREFACE,
  conventions: CONVENTIONS,
  intentIndex: INTENT_INDEX,
  chapters: CHAPTERS,
};
