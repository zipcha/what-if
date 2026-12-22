// 사이드 패널: 지금 이야기의 지도를 보여 주고, 고른 길로 들어가게 한다.
import type { Continue, Result } from '../shared/protocol';
import { type Branch, buildMap, countUnvisited, currentPath, type Spot } from '../shared/tree';
import type { Room } from '../shared/types';
import { roomOfUrl } from '../shared/zeta-url';
import { renderMap } from './view';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

const RETRY = '제타 탭을 새로고침한 뒤 다시 눌러 주세요.';
const ANSWER_NOT_CHANGED = '새 방은 열렸지만 답을 바꾸지 못했어요. 새 방에는 원래 골랐던 답이 들어 있어요.';

const REASONS: Record<string, string> = {
  busy: '이미 새 방을 만드는 중이에요.',
  'not-connected': `제타 화면과 연결되지 않았어요. ${RETRY}`,
  'room-changed': '그사이 다른 방으로 옮겨졌어요. 원래 방에서 다시 눌러 주세요.',
  'turn-not-found': '이 방에서 그 대화를 찾지 못해서 새 방을 만들지 않았어요.',
  'turn-changed': '그 자리의 대화가 바뀌어서 새 방을 만들지 않았어요.',
  'menu-not-found': `제타의 "여기서부터 새로하기" 메뉴를 찾지 못했어요. ${RETRY}`,
  'confirm-not-found': '제타의 "새로하기" 확인 창을 찾지 못했어요. 창이 떠 있다면 "취소"를 눌러 주세요.',
  'fork-refused':
    '제타가 새로하기를 거절했어요. 이 방이 "이어하기"에 보관된 대화면 그럴 수 있어요. 제타 대화 목록에서 이 캐릭터를 다시 열고, ☰ 메뉴의 "이어하기"에서 이 대화를 고른 뒤 다시 눌러 주세요.',
  'new-room-not-opened': '새 방이 열리지 않았어요. 잠시 뒤 다시 눌러 주세요.',
  'new-room-not-ready': ANSWER_NOT_CHANGED,
  'edit-not-opened': ANSWER_NOT_CHANGED,
  'save-unavailable': ANSWER_NOT_CHANGED,
  'format-mismatch': '새 방은 열렸지만, 이 답의 형식을 정확히 읽지 못해서 답을 바꾸지 않았어요.',
  'not-applied': '새 방은 열렸지만 답이 바뀌었는지 확인하지 못했어요. 새 방의 마지막 답을 확인해 주세요.',
};

let tabId: number | null = null;
let roomId: string | null = null;
let busy = false;
/** 펼쳐 둔 길. 지도를 다시 그려도 접히지 않게 기억한다 */
let open: string | null = null;
/** 마지막으로 그린 방. 방이 바뀌었을 때만 '지금 여기'로 내려간다 */
let shownRoom: string | null = null;

function status(text: string, error = false): void {
  $('status').textContent = text;
  $('status').className = error ? 'error' : '';
}

async function render(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const saved = await chrome.storage.local.get(null);
  const rooms = Object.entries(saved)
    .filter(([key]) => key.startsWith('room:'))
    .map(([, value]) => value as Room);

  tabId = tab?.id ?? null;
  roomId = roomOfUrl(tab?.url);
  const map = roomId ? buildMap(roomId, rooms) : [];
  const path = currentPath(map);
  const unvisited = countUnvisited(path);

  if (!roomId) $('hint').textContent = '제타 대화방을 열면 이야기의 지도가 그려져요.';
  else if (unvisited > 0) $('hint').textContent = `안 가 본 길이 ${unvisited}개 있어요.`;
  else if (path.some((s) => s.branches.length > 1)) $('hint').textContent = '여기까지의 길은 모두 가 봤어요.';
  else $('hint').textContent = '아직 갈림길이 없어요. 답을 재생성하면 길이 갈라져요.';

  const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
  $('map').replaceChildren(
    ...renderMap(map, { busy, open, onToggle: toggle, onGo: (spot, branch) => void goTo(spot, branch) }),
  );
  if (focused) [...document.querySelectorAll<HTMLElement>('[data-key]')].find((e) => e.dataset.key === focused)?.focus();
  if (roomId !== shownRoom && path.length > 0) {
    shownRoom = roomId;
    document.querySelector('.now')?.scrollIntoView({ block: 'end' });
  }
}

function toggle(key: string): void {
  open = open === key ? null : key;
  void render();
}

async function goTo(spot: Spot, branch: Branch): Promise<void> {
  if (busy || tabId === null || roomId === null) return;
  busy = true;
  const request: Continue = { type: 'zbm:continue', tabId, roomId, turnId: spot.id, candidateId: branch.candidate.id };
  status('그 갈림길로 돌아가고 있어요. 끝날 때까지 제타 화면을 누르지 말아 주세요.');
  await render();
  const result = (await chrome.runtime.sendMessage(request).catch(() => undefined)) as Result | undefined;
  busy = false;
  if (result?.ok) {
    open = null;
    status('새로운 길에 들어왔어요. 여기서부터 이야기가 달라져요. 하던 대화는 제타의 "이어하기"에 보관됐어요.');
  } else status(REASONS[result?.reason ?? ''] ?? `중간에 멈췄어요. 새 방이 생겼는지 확인해 주세요.`, true);
  await render();
}

chrome.storage.onChanged.addListener(() => void render());
chrome.tabs.onActivated.addListener(() => void render());
chrome.tabs.onUpdated.addListener((_id, change) => {
  if (change.url || change.status === 'complete') void render();
});
void render();
