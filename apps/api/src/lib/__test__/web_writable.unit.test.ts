import { PassThrough } from 'node:stream';

import { toWebWritable } from '../web_writable';

const collect = async (sink: PassThrough): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const chunk of sink) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString();
};

describe('toWebWritable', () => {
  it('pipes a web stream into a node writable and ends it', async () => {
    const sink = new PassThrough();
    const collected = collect(sink);
    const source = new Blob(['one ', 'two']).stream();
    await source.pipeTo(toWebWritable(sink));
    expect(await collected).toBe('one two');
    expect(sink.writableEnded).toBe(true);
  });
});
