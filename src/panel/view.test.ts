import { expect, it, vi } from 'vitest';
import { inherit, mergeObservation, START } from '../shared/room';
import { buildMap } from '../shared/tree';
import type { Room } from '../shared/types';
import { layoutMap } from './layout';
import { renderCard, renderGraph } from './view';

const see = (room: Room, userText: string, raws: string[], before: string | null = null) =>
  mergeObservation(room, { before, userText, raws, selected: 0 }, 1);
const empty = (id: string): Room => ({ id, turns: [], path: [] });
const root = see(see(empty('r'), '말1', ['가', '나', '@인물A: *묘사* <b>라</b>']), '말2', ['다']);
const [first] = root.turns;
const child = see(inherit(empty('c'), root, { roomId: 'r', turnId: first.id, candidateId: first.candidates[1].id }), '말1', [first.candidates[1].raw]);

const dotsOf = (id: string) => layoutMap(buildMap(id, [root, child]));
const cardOf = (id: string, raw: string, busy = false, onGo = vi.fn()) =>
  renderCard(dotsOf(id).find((d) => d.branch.candidate.raw === raw)!, { busy, onGo });

it('답마다 점과 선을 하나씩 그리고, 올리거나 누른 점을 알린다', () => {
  const actions = { shown: null, onHover: vi.fn(), onPick: vi.fn() };
  const graph = renderGraph(dotsOf('c'), actions);
  const dots = [...graph.querySelectorAll<HTMLButtonElement>('.dot')];
  expect(dots.map((d) => d.className)).toEqual(['dot now', 'dot unvisited', 'dot visited', 'dot visited far']);
  expect(graph.querySelectorAll('path')).toHaveLength(4);
  dots[1].dispatchEvent(new Event('pointerenter'));
  dots[1].click();
  expect(actions.onHover).toHaveBeenCalledWith(dots[1].dataset.key);
  expect(actions.onPick).toHaveBeenCalledWith(dots[1].dataset.key);
});

it('갈라지는 자리의 점에만 캐릭터의 대사를 적는다', () => {
  const room = see(root, '말3', ['*묘사*\n\n대사', '마']);
  const graph = renderGraph(layoutMap(buildMap('r', [room])), { shown: null, onHover: vi.fn(), onPick: vi.fn() });
  const lines = [...graph.querySelectorAll('.dot')].map((d) => d.querySelector('.line')?.textContent);
  expect(lines).toEqual(['가', undefined, '대사', '마', '나', '<b>라</b>']);
});

it('옆의 답과 첫 대사가 같으면 서로 다른 줄을 적는다', () => {
  const linesOf = (...raws: string[]) => {
    const room = see(empty('s'), '말', raws, START);
    const graph = renderGraph(layoutMap(buildMap('s', [room])), { shown: null, onHover: vi.fn(), onPick: vi.fn() });
    return [...graph.querySelectorAll('.line')].map((e) => e.textContent);
  };
  expect(linesOf('*웃었다*\n\n……하인?\n\n들어와.', '*웃었다*\n\n……하인?\n\n돌아가.')).toEqual(['들어와.', '돌아가.']);
  expect(linesOf('*웃었다*\n\n하인?', '*울었다*\n\n하인?')).toEqual(['웃었다', '울었다']);
  expect(linesOf('하인?', '하인?\n\n들어와.')).toEqual(['하인?', '들어와.']);
});

it('안 가 본 길의 카드에서 그 답으로 가고, 새 방을 만드는 중에는 누를 수 없다', () => {
  const onGo = vi.fn();
  const raw = first.candidates[2].raw;
  const card = cardOf('r', raw, false, onGo);
  expect(card.querySelector('.state')?.textContent).toBe('안 가 본 길');
  expect(card.querySelector('b')).toBeNull(); // 대화 글은 HTML이 되지 않는다
  card.querySelector<HTMLButtonElement>('.go')?.click();
  expect(onGo.mock.calls[0][0].branch.candidate.raw).toBe(raw);
  expect(cardOf('r', raw, true).querySelector<HTMLButtonElement>('.go')?.disabled).toBe(true);
});

it('가 본 길은 다시 해 볼 수 있고, 다른 방에만 있는 자리와 지나온 답에는 버튼이 없다', () => {
  expect(cardOf('c', '가').querySelector('.go')?.textContent).toBe('이 답부터 다시 해 보기');
  expect(cardOf('c', '가').querySelector('.state')?.textContent).toBe('가 본 길 · 1턴 더 감');
  expect(cardOf('c', '다').querySelector('.go')).toBeNull();
  expect(cardOf('r', '가').querySelector('.go')).toBeNull();
});

it('내 말 없이 이어진 답과 이야기의 시작을 구분한다', () => {
  const userOf = (room: Room) => renderCard(layoutMap(buildMap(room.id, [room]))[0], { busy: false, onGo: vi.fn() }).querySelector('.user')?.textContent;
  expect(userOf(see(empty('a'), '', ['가'], START))).toBe('이야기의 시작');
  expect(userOf(see(empty('a'), '', ['가']))).toBe('이어진 이야기');
});
