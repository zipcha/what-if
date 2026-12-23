import { describe, expect, it } from 'vitest';
import { candidateId, inherit, livePath, mergeObservation, textKey } from './room';
import { buildMap, countUnvisited, currentPath, depthOf } from './tree';
import type { Room } from './types';

/** 바로 앞의 답, 내 메시지, 답들, 고른 답 */
type Seen = [before: string, user: string, raws: string[], selected: number];
const play = (room: Room, ...seen: Seen[]): Room =>
  seen.reduce(
    (r, [before, userText, raws, selected]) => mergeObservation(r, { before: textKey(before), userText, raws, selected }, 1),
    room,
  );
const none = (id: string): Room => ({ id, turns: [], path: [] });
/** 첫 갈림길에서 raw로 갈라진 방 */
const fork = (id: string, parent: Room, raw: string): Room =>
  play(inherit(none(id), parent, { roomId: parent.id, turnId: parent.path[0], candidateId: candidateId(raw) }), ['인트로', 'a', [raw], 0]);

const root = play(none('r1'), ['인트로', 'a', ['가', '나', '다'], 0], ['가', 'b', ['라'], 0], ['라', 'c', ['마', '바'], 1]);
const child = play(fork('r2', root, '나'), ['나', 'b', ['사'], 0]);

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

  it('같은 말을 했어도 앞에서 고른 답이 다르면 섞지 않는다', () => {
    const path = currentPath(buildMap('r1', [root, child]));
    expect(states(path)[1]).toBe('라:here');
  });

  it('갈라진 방에서 또 갈라져도 한 지도에 모인다', () => {
    const third = fork('r3', child, '다');
    const path = currentPath(buildMap('r3', [root, child, third]));
    expect(states(path)).toEqual(['가:visited 나:visited 다:here']);
    expect(countUnvisited(path)).toBe(0);
  });

  it('같은 답에서 다른 말을 했으면 이어지는 자리를 따로 둔다', () => {
    const again = play(fork('r4', root, '가'), ['가', 'z', ['하'], 0]);
    const [first] = buildMap('r4', [root, again]);
    expect(first.branches[0].next.map((s) => [s.userText, s.onPath])).toEqual([['z', true], ['b', false]]);
    expect(currentPath(buildMap('r4', [root, again])).map((s) => s.userText)).toEqual(['a', 'z']);
  });

  it('같은 답 뒤에서 같은 말을 했으면 다른 방에서 나온 답도 한 자리에 모은다', () => {
    const again = play(fork('r5', root, '가'), ['가', 'b', ['하'], 0]);
    expect(states(currentPath(buildMap('r5', [root, again])))[1]).toBe('하:here 라:visited');
  });

  it('부모 방의 기록이 없거나 서로 물려 있어도 멈추지 않는다', () => {
    expect(states(currentPath(buildMap('r2', [child])))[0]).toBe('가:unvisited 나:here 다:unvisited');
    const loop = (id: string, parent: string): Room => ({ ...root, id, origin: { roomId: parent, turnId: '', candidateId: '' } });
    expect(currentPath(buildMap('x', [loop('x', 'y'), loop('y', 'x')]))).toHaveLength(3);
  });

  it('관계없는 방은 넣지 않고, 기록이 없는 방은 빈 지도다', () => {
    const stranger = play(none('q'), ['인트로', 'a', ['나'], 0]);
    expect(states(currentPath(buildMap('r1', [root, stranger])))[0]).toContain('나:unvisited');
    expect(buildMap('없음', [root])).toEqual([]);
  });
});

describe('livePath', () => {
  it('지우고 다시 쓴 자리의 옛 대화는 뺀다', () => {
    const rewound = play(root, ['가', 'new', ['아'], 0]);
    expect(livePath(rewound).map((t) => t.userText)).toEqual(['a', 'new']);
    expect(rewound.turns).toHaveLength(4); // 저장은 남는다
  });

  it('뒤 대화를 지우고 앞자리로 돌아오면 그 뒤를 뺀다', () => {
    expect(livePath(play(root, ['인트로', 'a', ['가'], 0])).map((t) => t.userText)).toEqual(['a']);
  });

  it('못 본 턴이 사이에 있으면 끝에 잇는다', () => {
    expect(livePath(play(root, ['못 본 답', 'z', ['자'], 0])).map((t) => t.userText)).toEqual(['a', 'b', 'c', 'z']);
  });

  it('갈라진 방이 물려받은 길은 그대로 둔다', () => {
    expect(livePath(child).map((t) => t.userText)).toEqual(['a', 'b']);
  });
});
