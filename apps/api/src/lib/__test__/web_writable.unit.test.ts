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

describe('toWebWritable when the response goes away', () => {
  const stalledSource = () => {
    const cancelled = jest.fn();
    const source = new ReadableStream<Uint8Array>({
      pull: () => new Promise<void>(() => undefined),
      cancel: cancelled,
    });
    return { source, cancelled };
  };

  it('stops the pipe at once when the sink closes while the source is stalled', async () => {
    const sink = new PassThrough();
    const { source, cancelled } = stalledSource();
    const piped = source.pipeTo(toWebWritable(sink));
    sink.destroy();
    await expect(piped).rejects.toBeDefined();
    expect(cancelled).toHaveBeenCalled();
  });

  it('stops the pipe with the sink error', async () => {
    const sink = new PassThrough();
    const { source, cancelled } = stalledSource();
    const piped = source.pipeTo(toWebWritable(sink));
    const failure = new Error('socket reset');
    sink.destroy(failure);
    await expect(piped).rejects.toBe(failure);
    expect(cancelled).toHaveBeenCalled();
  });
});
