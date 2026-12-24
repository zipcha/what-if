// 언제나 지켜야 할 규칙을 무작위 이야기로 시험한다 (property test).
// 실패하면 fast-check가 가장 작은 반례와 seed를 보여 준다.
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bubble, lastAnswerRow, mount, pastAnswerRow, userRow } from '../frame/fixtures';
import { observe } from '../frame/read';
import { candidateId, inherit, livePath, mergeObservation, START, textKey } from './room';
import { buildMap, type Spot } from './tree';
import type { Observation, Room } from './types';

const none = (id: string): Room => ({ id, turns: [], path: [] });
const rawsOf = (room: Room) => new Set(room.turns.flatMap((t) => t.candidates.map((c) => c.raw)));

/** 한 턴: 내 메시지, 답의 수, 고른 답. 글자 종류를 줄여 같은 말이 자주 겹치게 한다 */
type Step = { user: string; count: number; pick: number };
const step: fc.Arbitrary<Step> = fc
  .record({ user: fc.constantFrom('응', '아니', ''), count: fc.integer({ min: 1, max: 3 }), pick: fc.nat(2) })
  .map((s) => ({ ...s, pick: s.pick % s.count }));
const story = (min: number, max: number) => fc.array(step, { minLength: min, maxLength: max });

/** 답의 글. 한 방 안에서는 서로 다르고, 다른 방의 같은 턴과는 같을 수 있다 */
const answer = (turn: number, n: number) => `@리안: ${turn}턴의 답 ${n}`;
const answers = (turn: number, count: number) => Array.from({ length: count }, (_, n) => answer(turn, n));

/** 이야기를 from번째 턴부터 이어서 읽는다 */
function play(room: Room, steps: Step[], from = 0, before = START): Room {
  steps.forEach((s, i) => {
    room = mergeObservation(room, { userText: s.user, before, raws: answers(from + i, s.count), selected: s.pick }, 1);
    before = textKey(answer(from + i, s.pick));
  });
  return room;
}

/** 아무 화면이나 아무 순서로 읽은 것. 앞 행을 못 읽은 경우(null)도 넣는다 */
const anySeen: fc.Arbitrary<Observation> = fc
  .record({
    userText: fc.constantFrom('응', '아니', '', null),
    before: fc.constantFrom(START, textKey('가'), textKey('나'), null),
    raws: fc.uniqueArray(fc.constantFrom('가', '나', '다', '라', '마'), { minLength: 1, maxLength: 4 }),
    selected: fc.nat(3),
  })
  .map((s) => ({ ...s, selected: s.selected % s.raws.length }));

describe('모으기', () => {
  it('한 번 모은 답은 무엇을 읽어도 사라지지 않는다', async () => {
    await fc.assert(
      fc.property(fc.array(anySeen, { maxLength: 12 }), (all) => {
        const room = all.reduce((r, s) => mergeObservation(r, s, 1), none('r'));
        expect(rawsOf(room)).toEqual(new Set(all.flatMap((s) => s.raws)));
      }),
    );
  });

  it('같은 화면을 두 번 읽어도 저장 내용이 바뀌지 않는다', async () => {
    await fc.assert(
      fc.property(fc.array(anySeen, { minLength: 1, maxLength: 12 }), (all) => {
        const room = all.reduce((r, s) => mergeObservation(r, s, 1), none('r'));
        expect(mergeObservation(room, all[all.length - 1], 2)).toBe(room);
      }),
    );
  });

  // D16: 칸 번호로 자리를 알아봐서, 긴 방을 새로고침하면 같은 답이 다른 자리가 됐다
  it('칸 번호가 밀려도 같은 자리로 알아본다', async () => {
    const show = (steps: Step[], start: number) => {
      const rows = steps.flatMap((s, i) => {
        const at = start + i * 2;
        const slides = answers(i, s.count).map((raw) => bubble('리안', `<p>${raw.replace('@리안: ', '')}</p>`));
        const last = i === steps.length - 1;
        return [
          userRow(at, `u${at}`, s.user || '말'),
          last ? lastAnswerRow(at + 1, `a${at}`, slides, s.pick) : pastAnswerRow(at + 1, `a${at}`, slides[s.pick]),
        ];
      });
      // 앞이 잘린 긴 방: 번호가 0보다 작은 행은 불러오지 않은 것이다
      mount(...rows.filter((_, i) => start + i >= 0));
      return observe(document)!;
    };
    await fc.assert(
      fc.property(story(3, 8), fc.integer({ min: 1, max: 20 }), fc.nat(20), (steps, start, shift) => {
        let room = none('r');
        for (let n = 1; n <= steps.length; n++) room = mergeObservation(room, show(steps.slice(0, n), start), 1);
        expect(room.path).toHaveLength(steps.length);
        // 마지막 답과 그 앞의 답까지는 늘 불러온다
        const moved = Math.max(start - shift, 3 - steps.length * 2 + 1);
        expect(mergeObservation(room, show(steps, moved), 2)).toBe(room);
      }),
    );
  });
});

/** 원래 방의 at번째 턴에서 pick번 답으로 갈라져 more를 이어 간 방 */
type Fork = { from: number; at: number; pick: number; more: Step[] };
const fork: fc.Arbitrary<Fork> = fc.record({ from: fc.nat(9), at: fc.nat(9), pick: fc.nat(2), more: story(0, 3) });

describe('갈라지기', () => {
  // D6: 원래 방으로 돌아갈 수 없어서 새 방이 답을 물려받는다
  it('새 방은 갈라진 자리까지의 답을 빠짐없이, 그 뒤의 답은 빼고 물려받는다', async () => {
    await fc.assert(
      fc.property(story(1, 8), fc.nat(7), fc.boolean(), (steps, n, readFirst) => {
        const at = n % steps.length;
        const parent = play(none('r'), steps);
        const chosen = answer(at, steps[at].pick);
        // 새 방의 마지막 답을 물려받기 전에 먼저 읽었을 수도 있다
        const own = readFirst ? mergeObservation(none('c'), { userText: null, before: null, raws: [chosen], selected: 0 }, 2) : none('c');
        const child = inherit(own, parent, { roomId: 'r', turnId: parent.path[at], candidateId: candidateId(chosen) });
        expect(livePath(child).map((t) => t.candidates.map((c) => c.raw))).toEqual(steps.slice(0, at + 1).map((s, i) => answers(i, s.count)));
      }),
    );
  });

  // D12: 자리 이름만으로 합치면 다른 길의 답이 섞인다
  it('지도의 한 자리에는 거기까지 똑같이 온 방들의 답만, 빠짐없이 모인다', async () => {
    await fc.assert(
      fc.property(story(1, 5), fc.array(fork, { maxLength: 4 }), fc.nat(9), (steps, forks, now) => {
        const plays = [steps];
        const rooms = [play(none('r0'), steps)];
        for (const f of forks) {
          const from = f.from % rooms.length;
          const parent = rooms[from];
          const at = f.at % plays[from].length;
          const turn = plays[from][at];
          const pick = f.pick % turn.count;
          const origin = { roomId: parent.id, turnId: parent.path[at], candidateId: candidateId(answer(at, pick)) };
          const before = at === 0 ? START : textKey(answer(at - 1, plays[from][at - 1].pick));
          let child = inherit(none(`r${rooms.length}`), parent, origin);
          child = mergeObservation(child, { userText: turn.user, before, raws: [answer(at, pick)], selected: 0 }, 1);
          rooms.push(play(child, f.more, at + 1, textKey(answer(at, pick))));
          plays.push([...plays[from].slice(0, at), { ...turn, pick }, ...f.more]);
        }

        // 기대하는 지도: 지나온 길(내 말과 고른 답)마다 그 자리에서 본 답들
        const expected: Record<string, Set<string>> = {};
        for (const p of plays) {
          let road = '';
          p.forEach((s, i) => {
            road += `/${s.user}`;
            expected[road] = new Set([...(expected[road] ?? []), ...answers(i, s.count)]);
            road += `>${answer(i, s.pick)}`;
          });
        }
        const actual: Record<string, Set<string>> = {};
        const walk = (spots: Spot[], road: string) => {
          for (const s of spots) {
            const here = `${road}/${s.userText}`;
            expect(actual[here]).toBeUndefined();
            actual[here] = new Set(s.branches.map((b) => b.candidate.raw));
            for (const b of s.branches) walk(b.next, `${here}>${b.candidate.raw}`);
          }
        };
        walk(buildMap(rooms[now % rooms.length].id, rooms), '');
        expect(actual).toEqual(expected);
      }),
    );
  });
});

// 알려진 결함: 답의 글이 완전히 같으면 앞 턴과 같은 자리로 봐서, 그 사이의 턴이 지도에서 빠진다.
// 무작위 이야기로 찾은 가장 작은 반례다. 고치면 이 테스트가 실패하므로 그때 fails를 뗀다.
it.fails('한 이야기에 같은 글의 답이 두 번 나와도 턴이 사라지지 않는다', () => {
  const first = mergeObservation(none('r'), { userText: '말1', before: START, raws: ['가'], selected: 0 }, 1);
  const second = mergeObservation(first, { userText: '말2', before: textKey('가'), raws: ['가'], selected: 0 }, 2);
  expect(second.path).toHaveLength(2);
});
