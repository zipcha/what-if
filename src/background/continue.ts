// "이 답으로 이어 가기": 새로하기 → 확인 → 새 방이 열리면 마지막 응답을 버린 답으로 교체 → 바뀌었는지 확인
import type { ConfirmFork, Continue, Result, ToFrame } from '../shared/protocol';
import { inherit } from '../shared/room';
import { sleep, waitFor } from '../shared/wait';
import { roomOfUrl } from '../shared/zeta-url';
import { findCandidate, getRoom, updateRoom } from './store';

const fail = (reason: string): Result => ({ ok: false, reason });

/** 받는 쪽이 아직 없으면 undefined */
async function ask(tabId: number, msg: ToFrame | ConfirmFork): Promise<Result | undefined> {
  try {
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch {
    return undefined;
  }
}

const currentRoom = async (tabId: number) => roomOfUrl((await chrome.tabs.get(tabId)).url);

let running = false;

export async function continueFrom(req: Continue): Promise<Result> {
  if (running) return fail('busy');
  running = true;
  try {
    return await run(req);
  } finally {
    running = false;
  }
}

async function run({ tabId, roomId, turnId, candidateId }: Continue): Promise<Result> {
  const parent = await getRoom(roomId);
  const turn = parent.turns.find((t) => t.id === turnId);
  // 지도에는 갈라진 다른 방에서만 나온 답도 보인다. 이 방에 없으면 다른 방에서 찾는다
  const candidate = turn?.candidates.find((c) => c.id === candidateId) ?? (await findCandidate(candidateId));
  const chosen = turn?.candidates.find((c) => c.id === turn.selected);
  if (!turn || !candidate || !chosen) return fail('turn-not-found');
  if ((await currentRoom(tabId)) !== roomId) return fail('room-changed');

  const opened = await ask(tabId, {
    type: 'zbm:frame:open-fork',
    roomId,
    userText: turn.userText,
    before: turn.before,
    raw: chosen.raw,
  });
  if (!opened) return fail('not-connected');
  if (!opened.ok) return opened;

  // 페이지가 통째로 바뀌면 대답을 못 받을 수 있다. 그때는 아래에서 주소로 판단한다
  const confirmed = await ask(tabId, { type: 'zbm:top:confirm-fork' });
  if (confirmed && !confirmed.ok) return confirmed;

  const newRoom = await waitFor(async () => {
    const now = await currentRoom(tabId);
    return now !== roomId ? now : null;
  }, 20_000, 200);
  if (!newRoom) return fail('new-room-not-opened');

  // 교체가 실패해도 새 방은 이미 생겼다. 원래 방의 답들부터 물려준다
  await updateRoom(newRoom, (room) => inherit(room, parent, { roomId, turnId, candidateId }));

  const target = { roomId: newRoom, raw: candidate.raw };
  const replaced = await waitFor(() => ask(tabId, { type: 'zbm:frame:replace', from: chosen.raw, ...target }), 20_000, 300);
  if (!replaced) return fail('new-room-not-ready');
  if (!replaced.ok) return replaced;

  const shown = await ask(tabId, { type: 'zbm:frame:verify', ...target });
  if (shown?.ok) return shown;

  // 저장돼도 화면은 옛 글일 수 있다 (spike 3-8). 새로고침해서 서버에 저장된 글을 본다
  await chrome.tabs.reload(tabId);
  await sleep(1000);
  const saved = await waitFor(async () => {
    const result = await ask(tabId, { type: 'zbm:frame:verify', ...target });
    return result?.ok ? result : null;
  }, 20_000, 300);
  return saved ?? fail('not-applied');
}
