const queues = new Map<string, { tail: Promise<void>; count: number }>();
// This application runs as one Node instance. Bound the queue as well as memory.
export async function withKeyLock<T>(key: string, action: () => Promise<T>): Promise<T> {
  const queue = queues.get(key) ?? { tail: Promise.resolve(), count: 0 };
  if (queue.count >= 32) throw new Error('operation_busy');
  const previous = queue.tail;
  let release!: () => void;
  queue.tail = new Promise<void>(resolve => { release = resolve; });
  queue.count += 1; queues.set(key, queue);
  await previous;
  try { return await action(); }
  finally { release(); queue.count -= 1; if (!queue.count) queues.delete(key); }
}

