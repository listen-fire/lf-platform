import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { MoreMenu } from '../more-menu';

describe('MoreMenu', () => {
  it('renders a closed More button', () => {
    const html = renderToStaticMarkup(
      createElement(MoreMenu, { items: [{ label: 'Remove', icon: null, onSelect: () => {} }], note: 'A plain line.' }),
    );
    expect(html).toContain('aria-label="More"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('Remove');
    expect(html).not.toContain('A plain line.');
  });
});
