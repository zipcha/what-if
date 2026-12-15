// 0.1.0에서 저장한 데이터를 0.1.1 모양으로 바꾼다: 자리 이름을 새 규칙으로, 버린 답을 갈라진 방에 물려주기
import { inherit, makeTurnId } from './room';
import type { Room } from './types';

export function migrateRooms(rooms: Room[]): Room[] {
  const newIds = new Map<string, string>();
  const renamed = new Map<string, Room>();
  for (const room of rooms) {
    const turns = room.turns.map((turn) => {
      const id = makeTurnId(turn.index, turn.userText);
      newIds.set(`${room.id} ${turn.id}`, id);
      return { ...turn, id };
    });
    renamed.set(room.id, { ...room, turns });
  }

  const done = new Map<string, Room>();
  const finish = (id: string): Room | undefined => {
    const room = renamed.get(id);
    if (!room || done.has(id)) return done.get(id);
    done.set(id, room); // 서로 물려 있는 데이터여도 멈추게 먼저 적어 둔다
    const parent = room.origin && finish(room.origin.roomId);
    if (room.origin && parent) {
      const turnId = newIds.get(`${parent.id} ${room.origin.turnId}`) ?? room.origin.turnId;
      done.set(id, inherit(room, parent, { ...room.origin, turnId }));
    }
    return done.get(id);
  };
  return rooms.map((r) => finish(r.id)!);
}
