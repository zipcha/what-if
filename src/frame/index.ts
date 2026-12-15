// 대화 iframe에서 실행된다. 마지막 응답의 후보를 저장하게 보내고, background가 시키는 동작을 한다.
import type { Result, ToBackground, ToFrame } from '../shared/protocol';
import { WARM_FRAME_SUFFIX } from '../shared/zeta-map';
import { openFork, replaceLast, verifyLast } from './act';
import { observe } from './read';

/** 변화를 모았다가 한 번에 읽는 시간 (생성 중에는 글자마다 변화가 온다) */
const GATHER_MS = 100;

/**
 * 이 iframe의 방 ID. iframe은 스스로 알 수 없어서 background에 물어본다.
 * 방을 옮기면 iframe이 통째로 새로 생기므로(spike 3-9) 한 번 정하면 바뀌지 않는다.
 */
let roomId: string | null = null;

async function send(msg: ToBackground): Promise<unknown> {
  try {
    return await chrome.runtime.sendMessage(msg);
  } catch {
    return undefined; // 확장을 새로고침하면 예전 스크립트는 연결이 끊긴다
  }
}

function run(msg: ToFrame): Promise<Result> {
  switch (msg.type) {
    case 'zbm:frame:open-fork':
      return openFork(document, msg.index, msg.turnId);
    case 'zbm:frame:replace':
      return replaceLast(document, msg.index, msg.raw);
    case 'zbm:frame:verify':
      return verifyLast(document, msg.index, msg.raw, 4000);
  }
}

if (!location.pathname.endsWith(WARM_FRAME_SUFFIX)) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = '';

  const read = async () => {
    timer = null;
    // 이어하기 미리보기도 대화 iframe을 쓰는데, 그때 주소는 다른 방이다. 미리보기에는 버튼 줄이 없어서 여기서 걸러진다
    const observation = observe(document);
    if (!observation) return;
    roomId ??= ((await send({ type: 'zbm:which-room' })) as string | null | undefined) ?? null;
    if (roomId === null) return;
    const json = JSON.stringify(observation);
    if (json === last) return;
    last = json;
    void send({ type: 'zbm:observed', roomId, observation });
  };
  const gather = () => {
    timer ??= setTimeout(() => void read(), GATHER_MS);
  };

  new MutationObserver(gather).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'data-key', 'data-index', 'disabled'],
  });
  gather();

  chrome.runtime.onMessage.addListener((msg: ToFrame, _sender, reply) => {
    if (!msg?.type?.startsWith('zbm:frame:') || roomId === null || msg.roomId !== roomId) return;
    run(msg).then(reply, () => reply({ ok: false, reason: 'unexpected' }));
    return true; // 나중에 대답한다
  });
}
