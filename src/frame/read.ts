// 제타 DOM을 읽는 함수들. 화면을 바꾸지 않는다.
import { makeTurnId } from '../shared/room';
import type { Observation } from '../shared/types';
import { SEL, SPEAKER_MAX_UP } from '../shared/zeta-map';

export const indexOf = (row: HTMLElement): number => Number(row.dataset.index);

/** 지금 DOM에 있는 행들. 가상 스크롤이라 DOM 순서는 믿지 않고 칸 번호로 정렬한다 */
export function rowsOf(doc: Document): HTMLElement[] {
  return [...doc.querySelectorAll<HTMLElement>(`${SEL.log} ${SEL.row}`)].sort((a, b) => indexOf(a) - indexOf(b));
}

/** 후보 하나를 제타 수정창의 원문과 똑같은 글로 바꾼다 (docs/spike.md 3-8) */
export function toRaw(scope: Element): string {
  return [...scope.querySelectorAll(SEL.body)]
    .map((body) => {
      const paragraphs = [...body.querySelectorAll(SEL.paragraph)];
      const text = (paragraphs.length > 0 ? paragraphs : [body]).map(paragraphText).join('\n\n');
      return `@${speakerOf(body, scope)}: ${text}`;
    })
    .join('\n\n');
}

function paragraphText(p: Element): string {
  return [...p.childNodes]
    .map((n) => (n.nodeName === 'EM' ? `*${n.textContent}*` : n.nodeName === 'BR' ? '\n' : (n.textContent ?? '')))
    .join('');
}

/** 화자 이름. 해설이면 빈 글자 */
function speakerOf(body: Element, scope: Element): string {
  let el: Element | null = body;
  for (let up = 0; up < SPEAKER_MAX_UP && el && el !== scope; up++) {
    el = el.parentElement;
    const names = el?.querySelectorAll(SEL.speaker);
    if (names?.length === 1) return names[0].textContent?.trim() ?? '';
    if (names && names.length > 1) return '';
  }
  return '';
}

/** 앞에서 가장 가까운 내 메시지 글 */
function userTextBefore(row: HTMLElement, rows: HTMLElement[]): string {
  const userRow = rows.filter((r) => indexOf(r) < indexOf(row) && r.querySelector(SEL.userBubble)).pop();
  return userRow?.querySelector(`${SEL.userBubble} ${SEL.body}`)?.textContent?.trim() ?? '';
}

export function turnIdOf(row: HTMLElement, rows: HTMLElement[]): string {
  return makeTurnId(indexOf(row), userTextBefore(row, rows));
}

const isLoading = (slide: Element) => slide.querySelector(SEL.loading) !== null;

/** 완성된 응답의 지금 보이는 후보. 생성 중(수정 버튼이 꺼짐)이거나 로딩 칸이 보이면 null */
export function activeSlideOf(row: HTMLElement): Element | null {
  const edit = row.querySelector<HTMLButtonElement>(SEL.edit);
  if (!edit || edit.disabled) return null;
  const active = row.querySelector(SEL.activeSlide);
  return active && !isLoading(active) ? active : null;
}

/**
 * 마지막 응답의 후보를 전부 읽는다. 후보는 마지막 응답에만 있다.
 * 생성 중에는 null이라 쓰다 만 글은 저장되지 않는다.
 */
export function observe(doc: Document): Observation | null {
  const rows = rowsOf(doc);
  const row = rows.at(-1);
  const active = row && activeSlideOf(row);
  if (!row || !active) return null;

  const slides = [...row.querySelectorAll(SEL.slide)].filter((s) => !isLoading(s));
  const raws = slides.map(toRaw);
  if (raws.includes('')) return null;
  return {
    turnId: turnIdOf(row, rows),
    index: indexOf(row),
    userText: userTextBefore(row, rows),
    raws,
    selected: slides.indexOf(active),
  };
}
