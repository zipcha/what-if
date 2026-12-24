// 제타 화면을 대신 눌러 주는 동작들
import type { OpenFork, Result } from '../shared/protocol';
import { textKey } from '../shared/room';
import { sleep, waitFor } from '../shared/wait';
import { SEL, SETTLE_MS, TEXT } from '../shared/zeta-map';
import { activeSlideOf, contextOf, rawOf, rowsOf, toRaw } from './read';

const fail = (reason: string, detail?: string): Result => ({ ok: false, reason, ...(detail ? { detail } : {}) });

type Spot = Pick<OpenFork, 'userText' | 'before' | 'raw'>;

/** 고른 답, 내 메시지, 그 앞의 글이 모두 맞는 행. 칸 번호는 바뀔 수 있어서 글로 찾는다 */
function matchRow(doc: Document, spot: Spot): HTMLElement | undefined {
  const rows = rowsOf(doc);
  const answer = textKey(spot.raw);
  return rows.findLast((row) => {
    if (row.querySelector(SEL.userBubble) || textKey(rawOf(row)) !== answer) return false;
    // 0.2.0에서 옮긴 자리는 앞의 글을 모르고 내 메시지도 틀릴 수 있다. 답의 글만 본다
    if (!spot.before) return true;
    const { userText, before } = contextOf(doc, row, rows);
    return userText === spot.userText && (!before || before === spot.before);
  });
}

/** 앞 턴은 화면 밖이라 DOM에 없을 수 있다. 맨 아래에서 위로 올라가며 찾는다 */
export async function findRow(doc: Document, spot: Spot): Promise<HTMLElement | null> {
  const visible = matchRow(doc, spot);
  if (visible) return visible;
  const log = doc.querySelector<HTMLElement>(SEL.log);
  if (!log) return null;
  log.scrollTop = 0; // 목록이 뒤집혀 있어서 0이 맨 아래고 위로 갈수록 음수다 (spike 3-9)
  await sleep(120);

  let stuck = 0;
  // 위로 끝까지 가면 이전 대화를 더 불러올 수 있어서, 안 움직여도 몇 번 더 기다린다
  while (stuck < 15) {
    const found = matchRow(doc, spot);
    if (found) return found;
    const before = log.scrollTop;
    log.scrollTop = before - Math.max(log.clientHeight * 0.8, 100);
    await sleep(120);
    stuck = log.scrollTop === before ? stuck + 1 : 0;
  }
  return null;
}

/** 그 응답의 우클릭 메뉴에서 "여기서부터 새로하기"를 누른다. 확인 창은 최상위 프레임이 맡는다 */
export async function openFork(doc: Document, spot: Spot): Promise<Result> {
  const found = await findRow(doc, spot);
  if (!found) return fail('turn-not-found');
  const key = found.dataset.key;
  found.scrollIntoView({ block: 'center' });
  await sleep(200);
  // 스크롤하면서 행이 다시 그려졌을 수 있어서 새로 찾는다
  const row = rowsOf(doc).find((r) => r.dataset.key === key);
  if (!row || textKey(rawOf(row)) !== textKey(spot.raw)) return fail('turn-not-found');

  // 마지막 답에는 후보가 칸마다 들어 있고 보이는 칸은 하나뿐이다
  const slide = row.querySelector(SEL.activeSlide);
  const trigger = (slide ?? row).querySelector<HTMLElement>(SEL.menuTrigger);
  if (!trigger) return fail('menu-not-opened', `말풍선 없음, 후보 칸 ${row.querySelectorAll(SEL.slide).length}`);
  // 글이 있는 곳을 누른다. 말풍선 묶음의 왼쪽 위에는 프로필 버튼이 있어서, 거기서는 메시지 메뉴가 열리지 않는다
  // (2026-12-24 실제 제타의 진단: 누른 곳이 button이었고 제타가 받지 않았다)
  const body = trigger.querySelector<HTMLElement>(SEL.body) ?? trigger;
  // 답이 화면보다 길면 행의 가운데를 맞춰도 첫 말풍선은 화면 밖이다
  body.scrollIntoView({ block: 'center' });
  await sleep(100);
  if (!body.isConnected) return fail('menu-not-opened', '말풍선이 다시 그려짐');

  const box = body.getBoundingClientRect();
  const x = box.x + Math.min(20, box.width / 2);
  const y = box.y + Math.min(10, box.height / 2);
  // 진짜 우클릭은 그 자리의 가장 안쪽 요소에서 시작한다. 글 밖의 요소가 잡히면 글 자체에 보낸다
  const hit = typeof doc.elementFromPoint === 'function' ? doc.elementFromPoint(x, y) : null;
  const target = hit && body.contains(hit) ? hit : body;
  const view = doc.defaultView ?? window;
  const at = { bubbles: true, cancelable: true, composed: true, button: 2, buttons: 2, clientX: x, clientY: y };

  // 메뉴가 안 열리면 무엇이 일어났는지 알리려고, 우클릭 뒤에 새로 생긴 요소를 적어 둔다 (글은 적지 않는다)
  const added: string[] = [];
  const watcher = new view.MutationObserver((changes) => {
    for (const node of changes.flatMap((c) => [...c.addedNodes])) {
      if (node.nodeType !== 1 || added.length >= 4) continue;
      const el = node as Element;
      const role = el.getAttribute('role');
      added.push(`${el.tagName.toLowerCase()}${role ? `[${role}]` : ''} 버튼 ${el.querySelectorAll('button').length}`);
    }
  });
  watcher.observe(doc.documentElement, { subtree: true, childList: true });

  const menu = () => [...doc.querySelectorAll<HTMLElement>(SEL.menuButton)];
  const forkItem = () => menu().find((b) => b.textContent?.trim() === TEXT.forkMenu);

  const handled = [!target.dispatchEvent(new view.MouseEvent('contextmenu', at))];
  let item = await waitFor(forkItem, 1200);
  if (!item && menu().length === 0) {
    // 두 번째 시도: 마우스를 누르고 떼는 것부터 차례로 보낸다
    const Pointer = view.PointerEvent ?? view.MouseEvent;
    target.dispatchEvent(new Pointer('pointerdown', at));
    target.dispatchEvent(new view.MouseEvent('mousedown', at));
    handled.push(!target.dispatchEvent(new view.MouseEvent('contextmenu', at)));
    target.dispatchEvent(new Pointer('pointerup', { ...at, buttons: 0 }));
    target.dispatchEvent(new view.MouseEvent('mouseup', { ...at, buttons: 0 }));
    item = await waitFor(forkItem, 2000);
  }
  watcher.disconnect();
  if (!item) {
    const names = menu().slice(0, 8).map((b) => b.textContent?.trim().slice(0, 12));
    const detail = [
      `후보 칸 ${slide ? '있음' : '없음'}`,
      `누른 곳 ${target.tagName.toLowerCase()} ${Math.round(x)},${Math.round(y)} / 화면 ${view.innerWidth}x${view.innerHeight}`,
      `그 자리에 있던 것 ${hit ? `${hit.tagName.toLowerCase()}${body.contains(hit) ? '(글 안)' : '(글 밖)'}` : '모름'}`,
      `글 ${Math.round(box.width)}x${Math.round(box.height)}, 묶음 안 버튼 ${trigger.querySelectorAll('button').length}`,
      `제타가 받음 ${handled.join(',')}`,
      `새로 생긴 것 ${added.join('; ') || '없음'}`,
      `메뉴 버튼 ${names.join('|') || '없음'}`,
    ].join(' · ');
    return fail(menu().length > 0 ? 'fork-item-not-found' : 'menu-not-opened', detail);
  }
  item.click();
  return { ok: true };
}

/** 줄바꿈이나 띄어쓰기 개수 차이는 같은 글로 본다 */
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** 마지막 응답이 다 완성됐으면 그 행과 보이는 후보 */
function lastAnswer(doc: Document) {
  const row = rowsOf(doc).at(-1);
  const slide = row ? activeSlideOf(row) : null;
  return row && slide ? { row, slide } : null;
}

/** 새 방의 마지막 응답을 raw로 바꿔 저장한다. 갈라진 자리의 답(from)이 맞을 때만 건드린다 */
export async function replaceLast(doc: Document, from: string, raw: string): Promise<Result> {
  const answer = await waitFor(() => {
    const last = lastAnswer(doc);
    return last && [textKey(from), textKey(raw)].includes(textKey(toRaw(last.slide))) ? last : null;
  }, 15_000);
  if (!answer) return fail('new-room-not-ready');

  const current = toRaw(answer.slide);
  if (squash(current) === squash(raw)) return { ok: true };
  answer.row.querySelector<HTMLButtonElement>(SEL.edit)?.click();

  const textarea = await waitFor(() => {
    const area = doc.querySelector<HTMLTextAreaElement>(SEL.textarea);
    return doc.querySelector(SEL.saveEdit) && area?.value ? area : null;
  }, 5000);
  if (!textarea) return fail('edit-not-opened');

  // 우리가 읽은 글과 제타의 원문이 다르면 형식을 잘못 안 것이다. 망가진 글을 저장하지 않고 멈춘다
  if (squash(textarea.value) !== squash(current)) {
    doc.querySelector<HTMLButtonElement>(SEL.cancelEdit)?.click();
    return fail('format-mismatch');
  }

  // React가 알아채도록 브라우저 원래의 setter로 넣고 input 이벤트를 보낸다 (z-2와 같은 방법)
  const view = doc.defaultView ?? window;
  Object.getOwnPropertyDescriptor(view.HTMLTextAreaElement.prototype, 'value')?.set?.call(textarea, raw);
  textarea.dispatchEvent(new view.Event('input', { bubbles: true }));
  await sleep(SETTLE_MS);

  const save = doc.querySelector<HTMLButtonElement>(SEL.saveEdit);
  if (!save || save.disabled) return fail('save-unavailable');
  save.click();
  const closed = await waitFor(() => doc.querySelector(SEL.saveEdit) === null, 5000);
  return closed ? { ok: true } : fail('save-unavailable');
}

/** 마지막 응답이 정말 raw로 바뀌었는지 본다 */
export async function verifyLast(doc: Document, raw: string, timeoutMs: number): Promise<Result> {
  const same = await waitFor(() => {
    const answer = lastAnswer(doc);
    return answer !== null && squash(toRaw(answer.slide)) === squash(raw);
  }, timeoutMs);
  return same ? { ok: true } : fail('not-applied');
}
