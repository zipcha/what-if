// 최상위 프레임에서 실행된다. 제타의 확인 창이 여기에 떠서, 그 버튼만 맡는다.
import type { ConfirmFork } from '../shared/protocol';
import { confirmFork } from './confirm';

chrome.runtime.onMessage.addListener((msg: ConfirmFork, _sender, reply) => {
  if (msg?.type !== 'zbm:top:confirm-fork') return;
  confirmFork(document).then(reply, () => reply({ ok: false, reason: 'unexpected' }));
  return true; // 나중에 대답한다
});
