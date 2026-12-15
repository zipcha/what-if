export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Maybe<T> = T | null | undefined | false;

/** read가 값을 줄 때까지 되풀이한다. 시간이 다 되면 null */
export async function waitFor<T>(
  read: () => Maybe<T> | Promise<Maybe<T>>,
  timeoutMs: number,
  everyMs = 100,
): Promise<T | null> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() >= until) return null;
    await sleep(everyMs);
  }
}
