import type { Result } from '../shared/protocol';
import { waitFor } from '../shared/wait';
import { TEXT } from '../shared/zeta-map';

/** 자식 요소를 뺀 자기 글 */
const ownText = (e: Element) =>
  [...e.childNodes].map((n) => (n.nodeType === Node.TEXT_NODE ? n.textContent : '')).join('');

/**
 * "여기서부터 새로 할까요?" 확인 창의 "새로하기"를 누르고 결과를 기다린다.
 * - "취소"가 같이 있을 때만 그 창으로 본다
 * - 주소가 바뀌면 성공, 제타가 실패 안내를 띄우면 실패. 보관된 방에서는 제타가 늘 거절한다 (spike 3-10)
 */
export async function confirmFork(doc: Document, findMs = 5000, resultMs = 20_000): Promise<Result> {
  const button = await waitFor(() => {
    const buttons = [...doc.querySelectorAll<HTMLButtonElement>('button')];
    const has = (text: string) => buttons.find((b) => b.textContent?.trim() === text);
    return has(TEXT.forkCancel) && has(TEXT.forkConfirm);
  }, findMs);
  if (!button) return { ok: false, reason: 'confirm-not-found' };

  // 실패 안내는 몇 초 남아 있다. 앞서 실패한 안내를 이번 결과로 착각하지 않게 사라진 뒤에 누른다
  // 제타는 이 문구를 span에 그린다. 페이지 전체 글을 보면 스크립트 안의 문구까지 걸린다
  const refused = () => [...doc.querySelectorAll('span, p, div')].some((e) => ownText(e).includes(TEXT.forkFailed));
  await waitFor(() => !refused(), 8000);

  const before = doc.location.pathname;
  button.click();
  const result = await waitFor(() => {
    if (doc.location.pathname !== before) return 'moved';
    return refused() ? 'refused' : null;
  }, resultMs);
  if (result === 'moved') return { ok: true };
  return { ok: false, reason: result === 'refused' ? 'fork-refused' : 'new-room-not-opened' };
}
