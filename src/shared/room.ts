// 저장 데이터를 다루는 순수 함수들
import type { Candidate, Observation, Origin, Room, Turn } from './types';

function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}-${h.toString(36)}`;
}

export const candidateId = (raw: string): string => hash(raw);

/**
 * 답이 달린 자리의 이름: 칸 번호 + 내 메시지 글.
 * 메시지 키는 쓰지 않는다. 새로하기로 생긴 방에서는 키가 전부 바뀌지만 칸 번호와 글은 그대로라서,
 * 이렇게 해야 원래 방의 버린 답을 새 방에서도 같은 자리로 알아본다.
 */
export const makeTurnId = (index: number, userText: string): string => `${index}|${hash(userText)}`;

function union(a: Candidate[], b: Candidate[]): Candidate[] {
  return [...a, ...b.filter((c) => !a.some((x) => x.id === c.id))];
}

const byIndex = (a: Turn, b: Turn) => a.index - b.index;

/**
 * 화면에서 읽은 답들을 저장된 방에 합친다. 한 번 저장한 답은 화면에서 사라져도 지우지 않는다.
 * 바뀐 게 없으면 받은 room을 그대로 돌려준다 (저장을 건너뛸 수 있게).
 */
export function mergeObservation(room: Room, seen: Observation, now: number): Room {
  const selectedRaw = seen.raws[seen.selected];
  if (selectedRaw === undefined) return room;
  const selected = candidateId(selectedRaw);

  const old = room.turns.find((t) => t.id === seen.turnId);
  const fresh = union([], seen.raws.map((raw) => ({ id: candidateId(raw), raw, createdAt: now })));
  const candidates = union(old?.candidates ?? [], fresh);
  if (old && old.selected === selected && candidates.length === old.candidates.length) return room;

  const turn: Turn = { id: seen.turnId, index: seen.index, userText: seen.userText, candidates, selected };
  return { ...room, turns: [...room.turns.filter((t) => t.id !== seen.turnId), turn].sort(byIndex) };
}

/**
 * 새로하기로 생긴 방에 원래 방의 답들을 물려준다. 갈라진 자리까지는 두 방의 대화가 같다.
 * 원래 방은 보관돼서 새로하기가 막히므로, 다른 답으로 갈아타는 일은 새 방에서 해야 한다 (spike 3-10).
 */
export function inherit(child: Room, parent: Room, origin: Origin): Room {
  const at = parent.turns.find((t) => t.id === origin.turnId)?.index ?? -1;
  const passed = parent.turns
    .filter((t) => t.index <= at)
    .map((t) => {
      const own = child.turns.find((c) => c.id === t.id);
      return own ? { ...own, candidates: union(t.candidates, own.candidates) } : t;
    });
  const rest = child.turns.filter((c) => !passed.some((t) => t.id === c.id));
  return { ...child, origin, turns: [...passed, ...rest].sort(byIndex) };
}

/** 원문을 화면에 보여 줄 조각으로 나눈다. 블록 앞의 `@이름: `은 뺀다 */
export function toPieces(raw: string): Array<{ text: string; action: boolean }> {
  return raw
    .replace(/(^|\n\n)@[^:\n]*: /g, '$1')
    .split('*')
    .map((text, i) => ({ text, action: i % 2 === 1 }))
    .filter((piece) => piece.text !== '');
}
