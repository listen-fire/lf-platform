// The story link's page: the diagram the server drew, inlined as data the
// bundle shows. Program text in that data must never break out of the page,
// and a program with an error gets words, not a picture.

import type { Server } from 'http';
import type { AddressInfo } from 'net';

import express from 'express';

jest.mock('../../../services/translation_graph/movement/story_token', () => ({ lookupStoryToken: jest.fn() }));
jest.mock('../../../services/translation_graph/movement/diagram', () => ({ servedDiagram: jest.fn() }));

import { servedDiagram, type DiagramView } from '../../../services/translation_graph/movement/diagram';
import { lookupStoryToken } from '../../../services/translation_graph/movement/story_token';
import { storyRouter } from '../story';

const HOSTILE = '</script><img src=x onerror=alert(1)>';

const view: DiagramView = {
  movement: { id: 'mov_1', name: 'Deal intake', validity: 'valid' },
  xml: '<bpmn:definitions id="Definitions_1"></bpmn:definitions>',
  steps: [
    {
      id: 'ServiceTask_1',
      kind: 'write',
      title: 'Write Slack Messages',
      lines: { start: 4, end: 4 },
      source: 'write ch-[:Messages]-> { … }',
      sets: [{ field: 'Message', value: HOSTILE, mode: 'replace' }],
    },
  ],
  rendererVersion: '0.16.2',
};

describe('/api/story/:token', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const app = express();
    app.use('/api/story', storyRouter);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    jest.mocked(lookupStoryToken).mockResolvedValue({ teamId: 'team_1', movementId: 'mov_1' } as never);
  });

  it('inlines the diagram as data that program text cannot break out of', async () => {
    jest.mocked(servedDiagram).mockResolvedValue({ ok: true, view });
    const res = await fetch(`${base}/api/story/story_abc`);
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('/story/diagram.js');
    const data = html.slice(html.indexOf('id="diagram-data"'));
    // The data block's own closing tag is the first `</script>` after it.
    const block = data.slice(0, data.indexOf('</script>'));
    expect(block).not.toContain('<img');
    const json = block.slice(block.indexOf('>') + 1);
    expect(JSON.parse(json).steps[0].sets[0].value).toBe(HOSTILE);
  });

  it('says in words that a program with an error has no picture', async () => {
    jest.mocked(servedDiagram).mockResolvedValue({ ok: false, reason: 'unreadable', movement: { id: 'mov_1', name: 'Deal intake' }, problems: [] });
    const res = await fetch(`${base}/api/story/story_abc`);
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('We can’t show this one right now');
    expect(html).not.toContain('diagram-data');
  });

  it('says a link that stands for nothing is not live', async () => {
    jest.mocked(lookupStoryToken).mockResolvedValue(null);
    const res = await fetch(`${base}/api/story/story_gone`);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('This link isn’t live');
  });
});
