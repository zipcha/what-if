// 테스트용 가짜 제타 DOM. 구조만 실제와 같고 글은 가짜다 (대화 내용을 저장소에 남기지 않는다).

export const bubble = (name: string, html: string) => `
<div><button type="button"><img></button><div>
  <div><span class="caption1">${name}</span></div>
  <div><div class="message-context-menu-trigger"><div class="chat">${html}</div></div></div>
</div></div>`;

export const narration = (html: string) => `
<div><div class="message-context-menu-trigger"><svg></svg><div><div class="chat">${html}</div></div></div></div>`;

export const userRow = (index: number, key: string, text: string) => `
<div data-index="${index}" data-key="${key}"><div><div><span class="caption1">나</span>
  <div><div class="bg-bubble-user message-context-menu-trigger"><div class="chat">${text}</div></div></div>
</div></div></div>`;

const LOADING = '<div data-testid="message-loading" data-paused="true"></div>';

/** 마지막 응답. 맨 끝에 로딩 칸이 붙고 버튼 줄이 있다. generating이면 버튼이 꺼져 있다 */
export function lastAnswerRow(index: number, key: string, slides: string[], active: number, generating = false): string {
  const all = generating ? slides : [...slides, LOADING];
  const html = all.map((s, i) => `<div class="swiper-slide${i === active ? ' swiper-slide-active' : ''}">${s}</div>`);
  return `
<div data-index="${index}" data-key="${key}">
  <section><div class="swiper"><div class="swiper-wrapper">${html.join('')}</div></div></section>
  <div><button aria-label="Edit message"${generating ? ' disabled' : ''}></button></div>
</div>`;
}

/** 지나간 응답. 고른 답만 남고 후보와 버튼 줄이 없다 */
export const pastAnswerRow = (index: number, key: string, html: string) =>
  `<div data-index="${index}" data-key="${key}"><section>${html}</section></div>`;

export function mount(...rows: string[]): void {
  document.body.innerHTML = `<div role="log"><div>${rows.join('')}</div></div><textarea name="message"></textarea>`;
}
