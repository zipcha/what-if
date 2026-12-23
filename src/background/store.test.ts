import { expect, it, vi } from 'vitest';
import { migrateStore } from './store';

it('migrateStore: 옮기기 전 데이터를 남기고, 두 번 옮기지 않는다', async () => {
  const candidates = [{ id: 'c', raw: '가', createdAt: 1 }];
  const old = { id: 'r', turns: [{ id: '2|x', index: 2, userText: '말', candidates, selected: 'c' }] };
  let saved: Record<string, unknown> = { version: 2, 'room:r': old };
  const set = vi.fn(async (next: object) => {
    saved = { ...saved, ...next };
  });
  vi.stubGlobal('chrome', { storage: { local: { get: async () => saved, set } } });

  await migrateStore();
  expect(saved['backup:v2']).toEqual([old]);
  expect(saved['room:r']).toEqual({
    id: 'r',
    turns: [{ id: '2|x', userText: '말', candidates, selected: 'c' }],
    path: ['2|x'],
  });

  await migrateStore();
  expect(set).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});
