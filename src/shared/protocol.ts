// 확장 안에서 주고받는 메시지. 응답이 필요한 것은 sendResponse로 돌려준다.
import type { Observation } from './types';

export type Result = { ok: true } | { ok: false; reason: string; /** 왜 멈췄는지 더 자세히. 대화 내용은 넣지 않는다 */ detail?: string };

/** frame → background */
export type WhichRoom = { type: 'zbm:which-room' };
export type Observed = { type: 'zbm:observed'; roomId: string; observation: Observation };

/** panel → background */
export type Continue = { type: 'zbm:continue'; tabId: number; roomId: string; turnId: string; candidateId: string };

/** background → frame. roomId가 다르면 frame은 대답하지 않는다 (옮기기 전 방의 iframe이 받을 수 있다) */
export type OpenFork = { type: 'zbm:frame:open-fork'; roomId: string; userText: string; before?: string; raw: string };
/** from = 갈라진 자리에서 원래 골랐던 답, raw = 새로 넣을 답 */
export type Replace = { type: 'zbm:frame:replace'; roomId: string; from: string; raw: string };
export type Verify = { type: 'zbm:frame:verify'; roomId: string; raw: string };

/** background → top */
export type ConfirmFork = { type: 'zbm:top:confirm-fork' };

export type ToBackground = WhichRoom | Observed | Continue;
export type ToFrame = OpenFork | Replace | Verify;
