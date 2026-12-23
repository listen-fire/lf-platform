import { readFileSync } from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { convert, htmlToText } from 'html-to-text';

// Expected strings were produced under domutils 3.1.0, before the root override moved the
// copy under htmlparser2 8 to 4.x: the move must not change what html-to-text writes.
const html = `<html><head><style>p{}</style></head><body><h1>Title &amp; more</h1>
<p>Hello <b>bold</b> <a href="https://example.com/x?a=1&b=2">link</a><br>line two &nbsp;&eacute;&#x1F600;</p>
<ul><li>one<ul><li>nested</li></ul></li><li>two</li></ul>
<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>
${'<div>'.repeat(60)}deep${'</div>'.repeat(60)}
<blockquote>quoted <i>text</i></blockquote><img alt="pic" src="x.png"><script>x</script><!-- c --></body></html>`;

describe('html-to-text under the domutils 4 override', () => {
  it('resolves htmlparser2 8 to a domutils 4.1 or later', () => {
    const fromHtmlToText = createRequire(require.resolve('html-to-text'));
    const htmlparser2Dir = path.dirname(path.dirname(fromHtmlToText.resolve('htmlparser2')));
    const domutilsEntry = createRequire(path.join(htmlparser2Dir, 'package.json')).resolve('domutils');
    const domutilsDir = domutilsEntry.slice(0, domutilsEntry.lastIndexOf('/domutils/') + '/domutils'.length);
    const { version } = JSON.parse(readFileSync(path.join(domutilsDir, 'package.json'), 'utf8')) as { version: string };
    const [major, minor] = version.split('.').map(Number);
    expect(major).toBe(4);
    expect(minor).toBeGreaterThanOrEqual(1);
  });

  it('converts links, lists, tables, nested blocks and entities as it did before', () => {
    expect(convert(html, {})).toBe(
      'TITLE & MORE\n\nHello bold link [https://example.com/x?a=1&b=2]\nline two \u00a0é😀\n\n * one\n   * nested\n * two\n\nAB12\n\ndeep\n\n> quoted text\n\npic [x.png]',
    );
  });

  it('converts with the selectors and word wrap the modules use', () => {
    expect(
      htmlToText(html, {
        wordwrap: 130,
        selectors: [
          { selector: 'img', format: 'skip' },
          { selector: 'a', options: { ignoreHref: false } },
        ],
      }),
    ).toBe('TITLE & MORE\n\nHello bold link [https://example.com/x?a=1&b=2]\nline two \u00a0é😀\n\n * one\n   * nested\n * two\n\nAB12\n\ndeep\n\n> quoted text');
  });
});
