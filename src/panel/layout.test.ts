import { expect, it } from 'vitest';
import type { Branch, BranchState, Spot } from '../shared/tree';
import { layoutMap } from './layout';

const b = (id: string, state: BranchState, next: Spot[] = []): Branch => ({
  candidate: { id, raw: id, createdAt: 1 },
  state,
  next,
});
const s = (id: string, onPath: boolean, ...branches: Branch[]): Spot => ({ id, userText: id, onPath, branches });
const at = (map: Spot[]) =>
  Object.fromEntries(layoutMap(map).map((d) => [d.branch.candidate.id, [d.col, d.lane, d.parent?.branch.candidate.id]]));

it('지금 이야기는 가운데 줄에, 다른 길은 위아래 줄에 놓고 갈라진 답에 잇는다', () => {
  const old = s('y', false, b('다', 'visited', [s('z', false, b('라', 'visited'))]));
  const map = [s('1', true, b('가', 'here', [s('2', true, b('나', 'here'), b('마', 'unvisited'))]), b('옛', 'visited', [old]))];
  expect(at(map)).toEqual({
    가: [0, 0, undefined],
    나: [1, 0, '가'],
    마: [1, -1, '가'],
    옛: [0, 1, undefined],
    다: [1, 1, '옛'],
    라: [2, 1, '다'],
  });
  expect(layoutMap(map).filter((d) => d.now).map((d) => d.branch.candidate.id)).toEqual(['나']);
});

it('지금 자리 뒤로 다른 방에서 더 간 길은 다른 줄에 놓는다', () => {
  expect(at([s('1', true, b('가', 'here', [s('2', false, b('나', 'visited'))]))]).나).toEqual([1, -1, '가']);
});

it('점끼리 겹치지 않고, 기록이 없으면 비어 있다', () => {
  const many = Array.from({ length: 6 }, (_, i) => b(`n${i}`, 'unvisited'));
  const dots = layoutMap([s('1', true, b('가', 'here', [s('2', true, b('나', 'here'), ...many)]), ...many)]);
  expect(new Set(dots.map((d) => `${d.col},${d.lane}`)).size).toBe(14);
  expect(new Set(dots.map((d) => d.key)).size).toBe(14);
  expect(layoutMap([])).toEqual([]);
});
