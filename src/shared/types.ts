/** 저장해 둔 답 하나 */
export type Candidate = {
  /** 글에서 만든 값. 같은 글이면 같은 id */
  id: string;
  /** 제타 수정창에 그대로 넣을 수 있는 원문 (`@이름: …`, `*묘사*`) */
  raw: string;
  createdAt: number;
};

/** 답이 달린 자리 하나 */
export type Turn = {
  /** 칸 번호와 내 메시지 글로 만든다 (room.ts의 makeTurnId) */
  id: string;
  index: number;
  userText: string;
  candidates: Candidate[];
  /** 지금 고른 답의 id */
  selected: string;
};

/** 이 방이 어디서 갈라져 나왔는지 */
export type Origin = { roomId: string; turnId: string; candidateId: string };

export type Room = { id: string; turns: Turn[]; origin?: Origin };

/** 화면에서 방금 읽은 답 목록 */
export type Observation = { turnId: string; index: number; userText: string; raws: string[]; selected: number };
