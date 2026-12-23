import { finished } from 'node:stream';
import type { Writable } from 'node:stream';

// Node's own Writable.toWeb is typed against the node:stream/web classes, which
// the global ReadableStream.pipeTo does not accept under @types/node 24. Like
// it, this errors the web stream when the sink closes early or fails, so a
// client that goes away releases a source that is waiting for its next chunk.
export function toWebWritable(sink: Writable): WritableStream<Uint8Array> {
  return new WritableStream<Uint8Array>({
    start: (controller) => {
      finished(sink, (error) => {
        // A late 'error' event after finished would otherwise be unhandled.
        sink.on('error', () => undefined);
        if (error) controller.error(error);
      });
    },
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
