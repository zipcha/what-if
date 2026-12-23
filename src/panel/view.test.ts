import { expect, it, vi } from 'vitest';
import { mergeObservation } from '../shared/room';
import { buildMap } from '../shared/tree';
import type { Room } from '../shared/types';
import { renderMap } from './view';

const turn = (room: Room, index: number, raws: string[]) =>
  mergeObservation(room, { before: null, userText: `말${index}`, raws, selected: 0 }, index);
const room = [[2, ['가', '@인물A: <b>나</b>']], [4, ['다']], [6, ['라']], [8, ['마']]].reduce<Room>(
  (r, [index, raws]) => turn(r, index as number, raws as string[]),
  { id: 'r', turns: [], path: [] },
);
const base = { busy: false, open: null, onToggle: vi.fn(), onGo: vi.fn() };

it('갈림이 없는 구간은 접고, 마지막 자리는 늘 보여 준다', () => {
  const items = renderMap(buildMap('r', [room]), base);
  expect(items.map((i) => i.className)).toEqual(['spot', 'straight', 'spot now']);
  expect(items[1].textContent).toBe('2턴');
});

it('길을 누르면 펼칠 키를 알리고, 펼친 길에서 고른 답으로 간다', () => {
  const [closed] = renderMap(buildMap('r', [room]), base);
  expect(closed.querySelector('.go')).toBeNull();
  closed.querySelector<HTMLButtonElement>('.head')?.click();
  const open = base.onToggle.mock.calls[0][0];

  const [opened] = renderMap(buildMap('r', [room]), { ...base, open });
  expect(opened.querySelector('b')).toBeNull(); // 대화 글은 HTML이 되지 않는다
  opened.querySelector<HTMLButtonElement>('.go')?.click();
  expect(base.onGo.mock.calls[0][1].candidate.raw).toBe('@인물A: <b>나</b>');
});

it('새 방을 만드는 중에는 누를 수 없다', () => {
  const open = `${room.path[0]}|${room.turns[0].candidates[1].id}`;
  const [item] = renderMap(buildMap('r', [room]), { ...base, open, busy: true });
  expect(item.querySelector<HTMLButtonElement>('.go')?.disabled).toBe(true);
});

it('내 말 없이 이어진 자리는 앞의 말을 되풀이하지 않는다', () => {
  const next = mergeObservation(room, { before: null, userText: '', raws: ['바'], selected: 0 }, 9);
  const now = renderMap(buildMap('r', [next]), base).at(-1);
  expect(now?.querySelector('.user')?.textContent).toBe('이어진 이야기');
});
