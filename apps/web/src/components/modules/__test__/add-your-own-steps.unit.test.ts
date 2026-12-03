import { addedHref, canInstall, firstStep, type ModulePreview } from '../add-your-own-steps';

const offer = {
  slug: 'acme',
  description: null,
  protocol: '2.1',
  connections: { triggers: [], methods: ['readRecord'] },
  plugins: null,
};
const slugTaken = {
  kind: 'slug-installed' as const,
  message: 'Already installed.',
};
const failure = { kind: 'unreachable' as const, message: 'No answer.' };

describe('firstStep', () => {
  it('the Plugins page goes straight to the address form', () =>
    expect(firstStep({ from: 'plugins', mcpAvailable: true })).toEqual({
      step: 'address',
    }));
  it('the Adapters page asks which kind first', () =>
    expect(firstStep({ from: 'adapters', mcpAvailable: true })).toEqual({
      step: 'choose',
    }));
  it('with MCP off the Adapters page skips the choice', () =>
    expect(firstStep({ from: 'adapters', mcpAvailable: false })).toEqual({
      step: 'address',
    }));
});

describe('canInstall', () => {
  it('a clean read can be installed', () => expect(canInstall({ ok: true, offer, problems: [] })).toBe(true));
  it('a preview with a problem cannot be installed', () => expect(canInstall({ ok: true, offer, problems: [slugTaken] })).toBe(false));
  it('a failed read cannot be installed', () => expect(canInstall({ ok: false, failure } satisfies ModulePreview)).toBe(false));
});

describe('addedHref', () => {
  it('a module with connections lands on its adapter', () => expect(addedHref({ slug: 'acme', offer })).toBe('/adapters/acme'));
  it('a plugin only module lands on its package, with its slug', () =>
    expect(
      addedHref({
        slug: 'words',
        offer: {
          ...offer,
          slug: 'words',
          connections: null,
          plugins: { package: '@acme/words', importLine: '', plugins: [] },
        },
      }),
    ).toBe('/plugins/%40acme/words?module=words'));
});
