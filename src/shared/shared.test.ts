import { describe, expect, it } from 'vitest';
import { migrateRooms } from './migrate';
import { candidateId, inherit, makeTurnId, mergeObservation, toPieces } from './room';
import type { Observation, Room } from './types';
import { roomOfUrl } from './zeta-url';

const empty: Room = { id: 'r1', turns: [] };
const seen = (raws: string[], selected: number, more: Partial<Observation> = {}): Observation => ({
  turnId: '2|u1',
  index: 2,
  userText: '질문1',
  raws,
  selected,
  ...more,
});

describe('mergeObservation', () => {
  it('재생성한 답을 더하고, 화면에서 사라진 답도 지우지 않는다', () => {
    let room = mergeObservation(empty, seen(['가', '나'], 1), 1);
    room = mergeObservation(room, seen(['나', '다'], 1), 2);
    expect(room.turns[0].candidates.map((c) => [c.raw, c.createdAt])).toEqual([['가', 1], ['나', 1], ['다', 2]]);
    expect(room.turns[0].selected).toBe(candidateId('다'));
  });

  it('바뀐 게 없으면 같은 객체를 돌려준다', () => {
    const room = mergeObservation(empty, seen(['가', '나'], 0), 1);
    expect(mergeObservation(room, seen(['가', '나'], 0), 2)).toBe(room);
  });

  it('턴을 칸 순서로 두고, 어디서 갈라졌는지는 지킨다', () => {
    const origin = { roomId: 'r0', turnId: 't', candidateId: 'c' };
    let room = mergeObservation({ ...empty, origin }, seen(['나'], 0, { turnId: '4|u2', index: 4 }), 1);
    room = mergeObservation(room, seen(['가'], 0), 1);
    expect(room.turns.map((t) => t.index)).toEqual([2, 4]);
    expect(room.origin).toBe(origin);
  });
});

describe('갈라진 방', () => {
  const parent = [
    seen(['가', '나'], 0),
    seen(['다', '라'], 1, { turnId: '4|u2', index: 4, userText: '질문2' }),
    seen(['마'], 0, { turnId: '6|u3', index: 6, userText: '질문3' }),
  ].reduce((room, s) => mergeObservation(room, s, 1), empty);
  const origin = { roomId: 'r1', turnId: '4|u2', candidateId: candidateId('다') };

  it('갈라진 자리까지의 답만 물려받고, 새 방에서 고른 답은 지킨다', () => {
    const child = mergeObservation({ id: 'r2', turns: [] }, seen(['다'], 0, { turnId: '4|u2', index: 4 }), 2);
    const result = inherit(child, parent, origin);
    expect(result.turns.map((t) => [t.index, t.candidates.map((c) => c.raw).join('')])).toEqual([[2, '가나'], [4, '다라']]);
    expect(result.turns[1].selected).toBe(candidateId('다'));
    expect(result.origin).toBe(origin);
  });

  it('예전 데이터의 자리 이름을 바꾸고 답을 물려준다', () => {
    const old: Room = { id: 'r2', turns: [], origin };
    const [child, root] = migrateRooms([old, parent]);
    expect(root.turns[1].id).toBe(makeTurnId(4, '질문2'));
    expect(child.origin?.turnId).toBe(makeTurnId(4, '질문2'));
    expect(child.turns.map((t) => t.index)).toEqual([2, 4]);
  });
});

it('toPieces: 이름표를 빼고 묘사를 나눈다', () => {
  expect(toPieces('@인물A: *묘사* 시간은 3: 00\n\n@: 해설')).toEqual([
    { text: '묘사', action: true },
    { text: ' 시간은 3: 00\n\n해설', action: false },
  ]);
});

it('roomOfUrl: 제타 대화방 주소에서만 방 ID를 읽는다', () => {
  expect(roomOfUrl('https://zeta-ai.io/ko/rooms/abc?x=1')).toBe('abc');
  expect(roomOfUrl('https://zeta-ai.io/ko')).toBeNull();
  expect(roomOfUrl('https://example.com/ko/rooms/abc')).toBeNull();
  expect(roomOfUrl(undefined)).toBeNull();
});
