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
  /** 처음 볼 때 한 번 정한다. 갈라진 방은 원래 방의 id를 물려받는다 */
  id: string;
  /** 바로 앞의 내 메시지. 내 말 없이 이어진 답이면 빈 글자 */
  userText: string;
  /** 그보다 앞에 있던 글에서 만든 값 (room.ts의 textKey). 못 읽었으면 없다 */
  before?: string;
  candidates: Candidate[];
  /** 지금 고른 답의 id */
  selected: string;
};

/** 이 방이 어디서 갈라져 나왔는지 */
export type Origin = { roomId: string; turnId: string; candidateId: string };

export type Room = {
  id: string;
  /** 지금까지 본 자리 전부. 제타에서 지운 자리도 남긴다 */
  turns: Turn[];
  /** 지금 이어져 있는 자리들의 id, 처음부터 순서대로 */
  path: string[];
  origin?: Origin;
};

/** 화면에서 방금 읽은 마지막 답 목록. null은 그 행이 화면 밖이라 못 읽은 것 */
export type Observation = { userText: string | null; before: string | null; raws: string[]; selected: number };
