// chrome.storage.local 읽고 쓰기. 쓰기는 한 줄로 세워서 서로 덮어쓰지 않게 한다.
import { migrateRooms } from '../shared/migrate';
import type { Candidate, Room } from '../shared/types';

const PREFIX = 'room:';
const VERSION_KEY = 'version';
const VERSION = 2;

export async function getRoom(id: string): Promise<Room> {
  const key = PREFIX + id;
  const saved = (await chrome.storage.local.get(key))[key] as Room | undefined;
  return saved ?? { id, turns: [] };
}

/** 어느 방에서든 같은 자리의 그 답을 찾는다. id를 글에서 만들어서 id가 같으면 글도 같다 */
export async function findCandidate(turnId: string, candidateId: string): Promise<Candidate | undefined> {
  const all = await chrome.storage.local.get(null);
  return Object.keys(all)
    .filter((key) => key.startsWith(PREFIX))
    .flatMap((key) => (all[key] as Room).turns)
    .filter((turn) => turn.id === turnId)
    .flatMap((turn) => turn.candidates)
    .find((candidate) => candidate.id === candidateId);
}

let queue: Promise<unknown> = Promise.resolve();

function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const job = queue.then(work);
  queue = job.catch(() => {});
  return job;
}

export function updateRoom(id: string, change: (room: Room) => Room): Promise<void> {
  return inOrder(async () => {
    const before = await getRoom(id);
    const after = change(before);
    if (after !== before) await chrome.storage.local.set({ [PREFIX + id]: after });
  });
}

/** 예전 모양으로 저장된 데이터를 한 번만 바꾼다. 다른 쓰기보다 먼저 줄을 세워야 한다 */
export function migrateStore(): Promise<void> {
  return inOrder(async () => {
    const all = await chrome.storage.local.get(null);
    if (all[VERSION_KEY] === VERSION) return;
    const rooms = Object.keys(all)
      .filter((key) => key.startsWith(PREFIX))
      .map((key) => all[key] as Room);
    const next = Object.fromEntries(migrateRooms(rooms).map((room) => [PREFIX + room.id, room]));
    await chrome.storage.local.set({ ...next, [VERSION_KEY]: VERSION });
  });
}
