// service worker: 후보 저장과 "이 답으로 이어 가기"의 순서를 맡는다.
import type { ToBackground } from '../shared/protocol';
import { mergeObservation } from '../shared/room';
import { roomOfUrl } from '../shared/zeta-url';
import { continueFrom } from './continue';
import { migrateStore, updateRoom } from './store';

void migrateStore().catch(() => {});
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.runtime.onMessage.addListener((msg: ToBackground, sender, reply) => {
  switch (msg?.type) {
    case 'zbm:which-room':
      reply(roomOfUrl(sender.tab?.url));
      return;
    case 'zbm:observed':
      void updateRoom(msg.roomId, (room) => mergeObservation(room, msg.observation, Date.now()));
      return;
    case 'zbm:continue':
      continueFrom(msg).then(reply, () => reply({ ok: false, reason: 'unexpected' }));
      return true; // 나중에 대답한다
  }
});
