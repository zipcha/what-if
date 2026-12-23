// 저장 데이터를 다루는 순수 함수들
import type { Candidate, Observation, Origin, Room, Turn } from './types';

function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}-${h.toString(36)}`;
}

export const candidateId = (raw: string): string => hash(raw);

/** 이야기의 맨 앞이라 앞에 아무 글도 없다는 표시 */
export const START = 'start';

/** 글이 같은지 견줄 때 쓰는 값. 띄어쓰기, 묘사 표시(*), 이름표의 차이는 무시한다 */
export const textKey = (raw: string): string =>
  hash(
    toPieces(raw)
      .map((p) => p.text)
      .join('')
      .replace(/\s+/g, ''),
  );

function union(a: Candidate[], b: Candidate[]): Candidate[] {
  return [...a, ...b.filter((c) => !a.some((x) => x.id === c.id))];
}

const shares = (a: Candidate[], b: Candidate[]) => a.some((x) => b.some((y) => y.id === x.id));

/** 지금 이어져 있는 자리들, 처음부터 순서대로 */
export function livePath(room: Room): Turn[] {
  return room.path.flatMap((id) => room.turns.find((t) => t.id === id) ?? []);
}

/**
 * 화면에서 읽은 답들을 저장된 방에 합친다. 한 번 저장한 답은 화면에서 사라져도 지우지 않는다.
 * 바뀐 게 없으면 받은 room을 그대로 돌려준다 (저장을 건너뛸 수 있게).
 *
 * 칸 번호는 쓰지 않는다. 불러온 메시지 안에서의 순번이라 긴 방에서는 바뀐다 (decisions.md D16).
 * 같은 답이 하나라도 있으면 같은 자리다. 답을 수정해서 하나도 안 겹치면 앞의 글과 내 메시지로 알아본다.
 */
export function mergeObservation(room: Room, seen: Observation, now: number): Room {
  const selectedRaw = seen.raws[seen.selected];
  if (selectedRaw === undefined) return room;
  const selected = candidateId(selectedRaw);
  const fresh = union([], seen.raws.map((raw) => ({ id: candidateId(raw), raw, createdAt: now })));

  const old =
    room.turns.find((t) => shares(t.candidates, fresh)) ??
    room.turns.find((t) => seen.before !== null && t.before === seen.before && t.userText === seen.userText);
  const turn: Turn = {
    id: old?.id ?? hash(JSON.stringify([seen.before, seen.userText, selectedRaw])),
    userText: seen.userText ?? old?.userText ?? '',
    before: seen.before ?? old?.before,
    candidates: union(old?.candidates ?? [], fresh),
    selected,
  };

  // 읽은 것은 늘 마지막 답이다. 저장된 길에서 그 뒤에 있던 자리는 제타에서 지워진 것이다
  let kept = room.path;
  const at = kept.indexOf(turn.id);
  if (at >= 0) kept = kept.slice(0, at);
  else {
    const previous = livePath(room).findLast((t) => t.candidates.some((c) => textKey(c.raw) === seen.before));
    if (previous) kept = kept.slice(0, kept.indexOf(previous.id) + 1);
  }
  const path = [...kept, turn.id];

  if (
    old &&
    path.length === room.path.length &&
    old.selected === selected &&
    old.userText === turn.userText &&
    old.before === turn.before &&
    old.candidates.length === turn.candidates.length
  )
    return room;
  return { ...room, turns: old ? room.turns.map((t) => (t === old ? turn : t)) : [...room.turns, turn], path };
}

/**
 * 새로하기로 생긴 방에 원래 방의 답들을 물려준다. 갈라진 자리까지는 두 방의 대화가 같다.
 * 원래 방은 보관돼서 새로하기가 막히므로, 다른 답으로 갈아타는 일은 새 방에서 해야 한다 (spike 3-10).
 */
export function inherit(child: Room, parent: Room, origin: Origin): Room {
  const line = livePath(parent);
  const own = livePath(child);
  const taken = new Set<Turn>();
  const passed = line.slice(0, line.findIndex((t) => t.id === origin.turnId) + 1).map((t) => {
    // 새 방을 먼저 읽었을 수 있다. 고른 답은 새 방의 것을 지킨다
    const mine = own.find((c) => c.id === t.id || shares(c.candidates, t.candidates));
    if (!mine) return t;
    taken.add(mine);
    return { ...t, candidates: union(t.candidates, mine.candidates), selected: mine.selected };
  });
  const turns = [...passed, ...own.filter((t) => !taken.has(t))];
  return { ...child, origin, turns, path: turns.map((t) => t.id) };
}

/** 원문을 화면에 보여 줄 조각으로 나눈다. 블록 앞의 `@이름: `은 뺀다 */
export function toPieces(raw: string): Array<{ text: string; action: boolean }> {
  return raw
    .replace(/(^|\n\n)@[^:\n]*: /g, '$1')
    .split('*')
    .map((text, i) => ({ text, action: i % 2 === 1 }))
    .filter((piece) => piece.text !== '');
}
