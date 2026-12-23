import { describe, expect, it } from 'vitest';
import { migrateRoom } from './migrate';
import { candidateId, inherit, livePath, mergeObservation, textKey, toPieces } from './room';
import type { Observation, Room } from './types';
import { roomOfUrl } from './zeta-url';

const empty: Room = { id: 'r1', turns: [], path: [] };
const seen = (raws: string[], selected: number, more: Partial<Observation> = {}): Observation => ({
  before: textKey('인트로'),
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

  it('전에 잘못 붙인 내 메시지는 다시 읽을 때 고치고, 모은 답은 지킨다', () => {
    const room = mergeObservation(empty, seen(['가', '나'], 0), 1);
    const [turn] = mergeObservation(room, seen(['가'], 0, { userText: '' }), 2).turns;
    expect([turn.userText, turn.candidates]).toEqual(['', room.turns[0].candidates]);
  });

  it('답을 수정해서 글이 바뀌어도 같은 자리로 본다', () => {
    const room = mergeObservation(empty, seen(['가'], 0), 1);
    const edited = mergeObservation(room, seen(['가2'], 0), 2);
    expect(edited.turns.map((t) => t.candidates.map((c) => c.raw))).toEqual([['가', '가2']]);
  });

  it('앞 행을 못 읽어도 겹치는 답으로 알아보고, 알던 내 메시지를 지킨다', () => {
    const room = mergeObservation(empty, seen(['가'], 0), 1);
    const next = mergeObservation(room, seen(['가', '나'], 1, { userText: null, before: null }), 2);
    expect(next.turns.map((t) => [t.userText, t.candidates.length])).toEqual([['질문1', 2]]);
  });
});

describe('갈라진 방', () => {
  const parent = [
    seen(['가', '나'], 0),
    seen(['다', '라'], 1, { before: textKey('가'), userText: '질문2' }),
    seen(['마'], 0, { before: textKey('라'), userText: '질문3' }),
  ].reduce((room, s) => mergeObservation(room, s, 1), empty);

  it('갈라진 자리까지의 답만 물려받고, 새 방에서 고른 답은 지킨다', () => {
    const origin = { roomId: 'r1', turnId: parent.path[1], candidateId: candidateId('다') };
    // 앞 행을 못 읽은 채 새 방을 먼저 저장한 경우
    const child = mergeObservation({ ...empty, id: 'r2' }, seen(['다'], 0, { userText: null, before: null }), 2);
    const result = inherit(child, parent, origin);
    expect(result.path).toEqual(parent.path.slice(0, 2));
    expect(livePath(result).map((t) => t.candidates.map((c) => c.raw).join(''))).toEqual(['가나', '다라']);
    expect(result.turns[1].selected).toBe(candidateId('다'));
    expect(result.origin).toBe(origin);
  });
});

it('migrateRoom: 칸 번호를 순서로 바꾸고, 잘못 붙은 내 메시지를 고치고, 답은 지킨다', () => {
  const turn = (id: string, index: number, raw: string, createdAt: number) => ({
    id, index, userText: '질문', candidates: [{ id: candidateId(raw), raw, createdAt }], selected: candidateId(raw),
  });
  const old = { id: 'r', turns: [turn('24', 24, '나', 2), turn('23', 23, '가', 1), turn('26', 26, '지움', 0)] };
  const room = migrateRoom(old);
  expect(room.path).toEqual(['23', '24']);
  expect(livePath(room).map((t) => t.userText)).toEqual(['질문', '']);
  expect(room.turns).toHaveLength(3);
  expect(room.turns[0]).not.toHaveProperty('index');
  expect(migrateRoom(room as never)).toBe(room);
  // 옮긴 자리도 화면에서 다시 읽으면 같은 자리다
  expect(mergeObservation(room, seen(['나', '다'], 1), 3).path).toEqual(['23', '24']);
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
