// 제타 화면 규칙을 모은 곳. 선택자와 화면 문구는 이 파일에만 둔다. 근거: docs/spike.md

export const SEL = {
  log: '[role="log"]',
  row: '[data-key]:not([data-key="first-guide"])',
  /** 대화 맨 위의 안내 행 */
  guide: '[data-key="first-guide"]',
  userBubble: '.bg-bubble-user',
  /** 후보 하나. 맨 끝 칸은 후보가 아니라 로딩 칸이다 */
  slide: '.swiper-slide',
  activeSlide: '.swiper-slide-active',
  loading: '[data-testid="message-loading"]',
  body: '.chat',
  paragraph: 'p',
  speaker: 'span.caption1',
  /** 우클릭 메뉴가 붙는 말풍선 묶음. 안에 버튼이 있을 수 있어서, 누를 때는 그 안의 글(body)을 누른다 */
  menuTrigger: '.message-context-menu-trigger',
  menuButton: 'ul button',
  edit: 'button[aria-label="Edit message"]',
  saveEdit: 'button[aria-label="Save edit"]',
  cancelEdit: 'button[aria-label="Cancel editing"]',
  textarea: 'textarea[name="message"]',
} as const;

/** 글자로만 찾을 수 있는 버튼들 (한국어 화면 기준) */
export const TEXT = {
  forkMenu: '여기서부터 새로하기',
  /** 확인 창은 iframe이 아니라 최상위 프레임에 뜬다 */
  forkConfirm: '새로하기',
  forkCancel: '취소',
  /** 제타가 새로하기를 거절할 때 최상위 프레임에 띄우는 안내 */
  forkFailed: '새로하기에 실패했어요',
} as const;

/** 본문(.chat)에서 위로 몇 단계까지 화자 이름을 찾을지 (z-2와 같은 규칙) */
export const SPEAKER_MAX_UP = 3;

/** 대화 내용이 없는 보조 iframe */
export const WARM_FRAME_SUFFIX = '/warm.html';

/** React가 입력값을 받아들일 때까지 기다리는 시간 (z-2에서 확인한 값) */
export const SETTLE_MS = 100;
