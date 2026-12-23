// 0.2.0까지 칸 번호로 저장한 방을 지금 모양으로 바꾼다. 자리 id와 모은 답은 그대로 둔다.
import type { Room, Turn } from './types';

export type OldTurn = Turn & { index: number };
export type OldRoom = Omit<Room, 'turns' | 'path'> & { turns: OldTurn[]; path?: string[] };

export function migrateRoom(room: OldRoom): Room {
  if (room.path) return room as Room;
  const first = (t: OldTurn) => Math.min(...t.candidates.map((c) => c.createdAt));
  const last = (t: OldTurn) => Math.max(...t.candidates.map((c) => c.createdAt));
  // 앞자리에 더 늦게 생긴 답이 있으면 그 뒤는 지우고 다시 쓴 대화다
  const rewound = (t: OldTurn) =>
    room.turns.some((u) => (u.index < t.index && last(u) > first(t)) || (u.index === t.index && last(u) > last(t)));
  const path = room.turns
    .filter((t) => !rewound(t))
    .sort((a, b) => a.index - b.index)
    .map((t) => t.id);
  const turns = room.turns.map(({ index, ...turn }) => ({
    ...turn,
    // 바로 앞 칸도 답이면 그 사이에 내 메시지가 없다 (decisions.md D15)
    userText: room.turns.some((u) => u.index === index - 1) ? '' : turn.userText,
  }));
  return { ...room, turns, path };
}
