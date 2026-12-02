import { resolveAdapterSlug } from '../translation_graph/adapters/registry';
import { builtInChannels } from './connection_usage';

// Kinds a credential or a built-in channel already stands for. Resolving each to
// its adapter slug lets one test cover a legacy kind-valued row ('CUSTOM_EMAIL')
// and a slug-valued row ('email'), which share a slug.
const COVERED_KINDS = [
  ...builtInChannels().map((channel) => channel.kind),
  'MAILGUN',
  'CUSTOM_EMAIL',
  'TWILIO',
  'SLACK',
  'ATTIO',
  'AFFINITY',
  'AIRTABLE',
  'GMAIL',
  'GRANOLA',
  'EVERTRACE',
  'DEALROOM',
  'NATIVE_VALUATIONS',
  'CHROME_EXTENSION',
  'API',
  'KG_MUTATION',
];

const COVERED_SLUGS = new Set(COVERED_KINDS.map(resolveAdapterSlug));

/** Whether a trigger is of a kind no credential or built-in channel covers, so only the Automations page can show it. */
export function isOtherTriggerKind(kind: string): boolean {
  return !COVERED_SLUGS.has(resolveAdapterSlug(kind));
}
