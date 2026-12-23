// 제타 화면을 대신 눌러 주는 동작들
import type { OpenFork, Result } from '../shared/protocol';
import { textKey } from '../shared/room';
import { sleep, waitFor } from '../shared/wait';
import { SEL, SETTLE_MS, TEXT } from '../shared/zeta-map';
import { activeSlideOf, contextOf, rawOf, rowsOf, toRaw } from './read';

const fail = (reason: string): Result => ({ ok: false, reason });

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

  const trigger = row.querySelector(SEL.menuTrigger);
  if (!trigger) return fail('menu-not-found');
  const box = trigger.getBoundingClientRect();
  const view = doc.defaultView ?? window;
  trigger.dispatchEvent(
    new view.MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      button: 2,
      clientX: box.x + 20,
      clientY: Math.max(box.y + 10, 80),
    }),
  );
  const item = await waitFor(
    () => [...doc.querySelectorAll<HTMLElement>(SEL.menuButton)].find((b) => b.textContent?.trim() === TEXT.forkMenu),
    3000,
  );
  if (!item) return fail('menu-not-found');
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
