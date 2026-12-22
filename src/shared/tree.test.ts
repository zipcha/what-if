import { describe, expect, it } from 'vitest';
import { candidateId, inherit, mergeObservation } from './room';
import { buildMap, countUnvisited, currentPath, depthOf, livePath } from './tree';
import type { Room } from './types';

/** 칸 번호, 내 메시지, 답들, 고른 답, 본 시각 */
type Seen = [index: number, user: string, raws: string[], selected: number, at: number];
const play = (room: Room, ...seen: Seen[]): Room =>
  seen.reduce(
    (r, [index, userText, raws, selected, at]) =>
      mergeObservation(r, { turnId: `${index}|${userText}`, index, userText, raws, selected }, at),
    room,
  );
const fork = (id: string, parent: Room, turnId: string, raw: string): Room =>
  inherit({ id, turns: [] }, parent, { roomId: parent.id, turnId, candidateId: candidateId(raw) });

const root = play({ id: 'r1', turns: [] }, [2, 'a', ['가', '나', '다'], 0, 1], [4, 'b', ['라'], 0, 2], [6, 'c', ['마', '바'], 1, 3]);
const child = play(fork('r2', root, '2|a', '나'), [2, 'a', ['나'], 0, 4], [4, 'b', ['사'], 0, 5]);

const states = (path: ReturnType<typeof currentPath>) =>
  path.map((s) => s.branches.map((b) => `${b.candidate.raw}:${b.state}`).join(' '));

describe('buildMap', () => {
  it('갈라진 적이 없으면 고른 답만 지나온 길이고 나머지는 안 가 본 길이다', () => {
    const path = currentPath(buildMap('r1', [root]));
    expect(states(path)).toEqual(['가:here 나:unvisited 다:unvisited', '라:here', '마:unvisited 바:here']);
    expect(countUnvisited(path)).toBe(3);
  });

  it('갈라진 방에서는 원래 길이 가 본 길로 보이고, 얼마나 갔는지 안다', () => {
    const path = currentPath(buildMap('r2', [root, child]));
    expect(states(path)).toEqual(['가:visited 나:here 다:unvisited', '사:here']);
    expect(depthOf(path[0].branches[0])).toBe(2);
  });

  it('이름이 같은 자리라도 다른 길 위에 있으면 섞지 않는다', () => {
    // 4|b는 두 방에 다 있지만 앞에서 고른 답이 다르다
    const path = currentPath(buildMap('r1', [root, child]));
    expect(states(path)[1]).toBe('라:here');
  });

  it('갈라진 방에서 또 갈라져도 한 지도에 모인다', () => {
    const third = play(fork('r3', child, '2|a', '다'), [2, 'a', ['다'], 0, 6]);
    const path = currentPath(buildMap('r3', [root, child, third]));
    expect(states(path)).toEqual(['가:visited 나:visited 다:here']);
    expect(countUnvisited(path)).toBe(0);
  });

  it('같은 답에서 다른 말을 했으면 이어지는 자리를 따로 둔다', () => {
    const again = play(fork('r4', root, '2|a', '가'), [2, 'a', ['가'], 0, 7], [4, 'z', ['하'], 0, 8]);
    const [first] = buildMap('r4', [root, again]);
    expect(first.branches[0].next.map((s) => [s.userText, s.onPath])).toEqual([['z', true], ['b', false]]);
    expect(currentPath(buildMap('r4', [root, again])).map((s) => s.userText)).toEqual(['a', 'z']);
  });

  it('부모 방의 기록이 없거나 서로 물려 있어도 멈추지 않는다', () => {
    expect(states(currentPath(buildMap('r2', [child])))[0]).toBe('가:unvisited 나:here 다:unvisited');
    const loop = (id: string, parent: string): Room => ({ ...root, id, origin: { roomId: parent, turnId: '', candidateId: '' } });
    expect(currentPath(buildMap('x', [loop('x', 'y'), loop('y', 'x')]))).toHaveLength(3);
  });

  it('관계없는 방은 넣지 않고, 기록이 없는 방은 빈 지도다', () => {
    const stranger = play({ id: 'q', turns: [] }, [2, 'a', ['나'], 0, 1]);
    expect(states(currentPath(buildMap('r1', [root, stranger])))[0]).toContain('나:unvisited');
    expect(buildMap('없음', [root])).toEqual([]);
  });
});

describe('livePath', () => {
  it('지우고 다시 쓴 자리의 옛 대화는 뺀다', () => {
    const rewound = play(root, [4, 'new', ['아'], 0, 9]);
    expect(livePath(rewound).map((t) => t.userText)).toEqual(['a', 'new']);
  });

  it('갈라진 방이 물려받은 길은 그대로 둔다', () => {
    expect(livePath(child).map((t) => t.userText)).toEqual(['a', 'b']);
  });
});
