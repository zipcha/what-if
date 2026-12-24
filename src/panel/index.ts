// 사이드 패널: 지금 이야기의 지도를 보여 주고, 고른 길로 들어가게 한다.
import type { Continue, Result } from '../shared/protocol';
import { buildMap, countUnvisited, currentPath } from '../shared/tree';
import type { Room } from '../shared/types';
import { roomOfUrl } from '../shared/zeta-url';
import { type Dot, layoutMap } from './layout';
import { renderCard, renderGraph } from './view';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

const RETRY = '제타 탭을 새로고침한 뒤 다시 눌러 주세요.';
const ANSWER_NOT_CHANGED = '새 방은 열렸지만 답을 바꾸지 못했어요. 새 방에는 원래 골랐던 답이 들어 있어요.';

const REASONS: Record<string, string> = {
  busy: '이미 새 방을 만드는 중이에요.',
  'not-connected': `제타 화면과 연결되지 않았어요. ${RETRY}`,
  'room-changed': '그사이 다른 방으로 옮겨졌어요. 원래 방에서 다시 눌러 주세요.',
  'turn-not-found': '이 방에서 그 대화를 찾지 못해서 새 방을 만들지 않았어요.',
  'menu-not-opened': `제타의 메시지 메뉴가 열리지 않았어요. ${RETRY}`,
  'fork-item-not-found': '제타의 메시지 메뉴에서 "여기서부터 새로하기"를 찾지 못했어요. 제타 화면이 한국어인지 확인해 주세요.',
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
let dots: Dot[] = [];
/** 마지막으로 손을 올린 점. 없으면 '지금 여기'의 카드를 보여 준다 */
let hovered: string | null = null;
/** 눌러서 고정한 점. 버튼까지 마우스를 옮기는 동안 카드가 바뀌지 않게 한다 */
let pinned: string | null = null;
/** 마지막으로 그린 방. 방이 바뀌었을 때만 '지금 여기'가 보이게 옮긴다 */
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
  else if (unvisited > 0) $('hint').textContent = `안 가 본 길이 ${unvisited}개 있어요. 노란 점을 눌러 그 길로 가 보세요.`;
  else if (path.some((s) => s.branches.length > 1)) $('hint').textContent = '여기까지의 길은 모두 가 봤어요. 제타에서 답을 재생성하면 새 길이 생겨요.';
  else $('hint').textContent = '아직 갈림길이 없어요. 제타에서 답을 재생성하면 길이 갈라져요.';

  dots = layoutMap(map);
  if (roomId !== shownRoom) hovered = pinned = null;
  const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
  $('legend').hidden = dots.length === 0;
  // 지도에 없는 길은 범례에서도 뺀다
  for (const state of ['visited', 'unvisited']) $(`legend-${state}`).hidden = !dots.some((d) => d.branch.state === state);
  $('map').replaceChildren(renderGraph(dots, { shown: shownDot()?.key ?? null, onHover: hover, onPick: pick }));
  if (focused) dotElement(focused)?.focus({ preventScroll: true });
  showCard();
  if (roomId !== shownRoom && dots.length > 0) {
    shownRoom = roomId;
    document.querySelector('.dot.now')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  if (unvisited > 0 && !unvisitedInView()) $('hint').textContent = `안 가 본 길이 ${unvisited}개 있어요. 지도를 옆으로 밀면 노란 점이 보여요.`;
}

/** 긴 이야기에서는 노란 점이 지도 밖에 있을 수 있다 */
function unvisitedInView(): boolean {
  const view = $('map').getBoundingClientRect();
  return [...document.querySelectorAll('.dot.unvisited')].some((e) => {
    const { left, right } = e.getBoundingClientRect();
    return left >= view.left && right <= view.right;
  });
}

const dotElement = (key: string) =>
  [...document.querySelectorAll<HTMLElement>('.dot')].find((e) => e.dataset.key === key);

function shownDot(): Dot | undefined {
  return dots.find((d) => d.key === (pinned ?? hovered)) ?? dots.find((d) => d.now);
}

function showCard(): void {
  const dot = shownDot();
  $('card').replaceChildren(...(dot ? [renderCard(dot, { busy, onGo: (d) => void goTo(d) })] : []));
  $('card').classList.toggle('pinned', pinned !== null);
  for (const e of document.querySelectorAll<HTMLElement>('.dot')) {
    e.setAttribute('aria-pressed', String(e.dataset.key === dot?.key));
  }
}

function hover(key: string): void {
  if (pinned !== null || hovered === key) return;
  hovered = key;
  showCard();
}

/** 한 번 누르면 고정하고, 같은 점을 다시 누르면 푼다 */
function pick(key: string): void {
  pinned = pinned === key ? null : key;
  hovered = key;
  showCard();
}

async function goTo({ spot, branch }: Dot): Promise<void> {
  if (busy || tabId === null || roomId === null) return;
  busy = true;
  const request: Continue = { type: 'zbm:continue', tabId, roomId, turnId: spot.id, candidateId: branch.candidate.id };
  status('그 갈림길로 돌아가고 있어요. 끝날 때까지 제타 화면을 누르지 말아 주세요.');
  await render();
  const result = (await chrome.runtime.sendMessage(request).catch(() => undefined)) as Result | undefined;
  busy = false;
  if (result?.ok) {
    hovered = pinned = null;
    status('새로운 길에 들어왔어요. 하던 대화는 제타의 ☰ 메뉴 → 이어하기에 있어요.');
  } else {
    const why = REASONS[result?.reason ?? ''] ?? '중간에 멈췄어요. 새 방이 생겼는지 확인해 주세요.';
    status(result?.detail ? `${why}\n[진단] ${result.detail}` : why, true);
  }
  await render();
}

chrome.storage.onChanged.addListener(() => void render());
chrome.tabs.onActivated.addListener(() => void render());
chrome.tabs.onUpdated.addListener((_id, change) => {
  if (change.url || change.status === 'complete') void render();
});
void render();
