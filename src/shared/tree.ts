// 저장된 방들을 이어서 "내 이야기 지도" 하나로 만드는 순수 함수들.
// 방 하나는 한 줄기 길이고, 갈라진 방들은 갈라진 자리까지 같은 길을 가진다.
import { livePath } from './room';
import type { Candidate, Room, Turn } from './types';

/** here = 지금 방이 지나온 길, visited = 다른 방에서 가 본 길, unvisited = 안 가 본 길 */
export type BranchState = 'here' | 'visited' | 'unvisited';

/** 갈림길에서 고를 수 있는 답 하나. 같은 답에서도 다른 말을 했으면 이어지는 자리가 여럿이다 */
export type Branch = { candidate: Candidate; state: BranchState; next: Spot[] };

/** 답이 달린 자리 하나 */
export type Spot = Pick<Turn, 'id' | 'userText' | 'before'> & {
  /** 지금 방에 있는 자리인가. 여기에서만 바로 갈라져 나갈 수 있다 (spike 3-10) */
  onPath: boolean;
  branches: Branch[];
};

/** 갈라지기 전의 맨 처음 방. 부모 기록이 없으면 거기서 멈춘다 */
function rootOf(room: Room, rooms: Map<string, Room>): string {
  const passed = new Set<string>();
  let now = room;
  while (now.origin && !passed.has(now.id)) {
    passed.add(now.id);
    const parent = rooms.get(now.origin.roomId);
    if (!parent) break;
    now = parent;
  }
  return now.id;
}

/**
 * 지금 방과 뿌리가 같은 방들을 겹쳐 지도를 만든다.
 * 처음부터 길을 따라가며 겹친다. 같은 답 뒤에서 같은 말을 했으면 같은 자리고, 앞에서 고른 답이 다르면 다른 자리다.
 */
export function buildMap(currentId: string, allRooms: Room[]): Spot[] {
  const rooms = new Map(allRooms.map((r) => [r.id, r]));
  const current = rooms.get(currentId);
  if (!current) return [];
  const root = rootOf(current, rooms);
  const others = allRooms.filter((r) => r.id !== currentId && rootOf(r, rooms) === root);

  const start: Spot[] = [];
  for (const room of [current, ...others]) {
    const here = room === current;
    let level = start;
    for (const turn of livePath(room)) {
      let spot = level.find((s) => s.id === turn.id || s.userText === turn.userText);
      if (!spot) {
        spot = { id: turn.id, userText: turn.userText, before: turn.before, onPath: here, branches: [] };
        level.push(spot);
      }
      for (const candidate of turn.candidates) {
        if (!spot.branches.some((b) => b.candidate.id === candidate.id))
          spot.branches.push({ candidate, state: 'unvisited', next: [] });
      }
      const taken = spot.branches.find((b) => b.candidate.id === turn.selected);
      if (!taken) break;
      if (here) taken.state = 'here';
      else if (taken.state === 'unvisited') taken.state = 'visited';
      level = taken.next;
    }
  }
  return start;
}

/** 지금 방이 지나온 자리들, 처음부터 순서대로 */
export function currentPath(map: Spot[]): Spot[] {
  const path: Spot[] = [];
  let spot = map.find((s) => s.onPath);
  while (spot) {
    path.push(spot);
    spot = spot.branches.find((b) => b.state === 'here')?.next.find((s) => s.onPath);
  }
  return path;
}

/** 그 답 뒤로 가장 멀리 간 길의 턴 수 */
export function depthOf(branch: Branch): number {
  return Math.max(0, ...branch.next.map((s) => 1 + Math.max(0, ...s.branches.map(depthOf))));
}

/** 지금 방에서 바로 들어갈 수 있는 안 가 본 길의 수 */
export function countUnvisited(path: Spot[]): number {
  return path.flatMap((s) => s.branches).filter((b) => b.state === 'unvisited').length;
}
