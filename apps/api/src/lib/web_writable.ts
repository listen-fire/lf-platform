import type { Writable } from 'node:stream';

// Node's own Writable.toWeb is typed against the node:stream/web classes, which
// the global ReadableStream.pipeTo does not accept under @types/node 24.
export function toWebWritable(sink: Writable): WritableStream<Uint8Array> {
  return new WritableStream<Uint8Array>({
    write: (chunk) =>
      new Promise<void>((resolve, reject) => {
        sink.write(chunk, (error) => (error ? reject(error) : resolve()));
      }),
    close: () => new Promise<void>((resolve) => sink.end(() => resolve())),
    abort: (reason) => {
      sink.destroy(reason instanceof Error ? reason : undefined);
    },
  });
}
