// A JSON file that several requests may change: one change at a time, so two writers can't both start
// from the same contents.
export interface FileIo {
  read(): Promise<string>;
  write(content: string): Promise<void>;
}

async function readJson<T>(io: FileIo, empty: T): Promise<T> {
  try {
    return JSON.parse(await io.read()) as T;
  } catch (err) {
    // Only a missing file is empty; anything else must not lead to it being overwritten.
    if (/\b404\b|ENOENT|not found/i.test(err instanceof Error ? err.message : "")) return empty;
    throw err;
  }
}

export type InTurn<T> = <R>(work: (contents: T) => Promise<R> | R) => Promise<R>;

export function queuedFile<T>(io: FileIo, empty: T): InTurn<T> {
  let queue: Promise<unknown> = Promise.resolve();
  return (work) => {
    const run = queue.then(async () => work(await readJson(io, empty)));
    queue = run.catch(() => {});
    return run;
  };
}
