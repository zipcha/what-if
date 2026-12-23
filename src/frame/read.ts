// 제타 DOM을 읽는 함수들. 화면을 바꾸지 않는다.
import { START, textKey } from '../shared/room';
import type { Observation } from '../shared/types';
import { SEL, SPEAKER_MAX_UP } from '../shared/zeta-map';

/** 지금 불러온 메시지 안에서의 순번. 옛 메시지를 더 불러오면 바뀌므로 저장하지 않는다 */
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

/** 그 행에 보이는 글의 원문. 후보가 여러 개면 고른 것 */
export const rawOf = (row: HTMLElement): string => toRaw(row.querySelector(SEL.activeSlide) ?? row);

/** back칸 앞의 행. 이야기의 맨 앞을 넘어가면 START, 화면 밖이라 DOM에 없으면 null */
function rowBefore(doc: Document, row: HTMLElement, rows: HTMLElement[], back: number) {
  const index = indexOf(row) - back;
  const found = rows.find((r) => indexOf(r) === index);
  if (found) return found;
  return index < 0 || doc.querySelector(`${SEL.log} ${SEL.guide}`) ? START : null;
}

/** 그 답 바로 앞의 내 메시지와, 그보다 앞에 있는 글 */
export function contextOf(doc: Document, row: HTMLElement, rows: HTMLElement[]): Pick<Observation, 'userText' | 'before'> {
  const previous = rowBefore(doc, row, rows, 1);
  if (previous === null) return { userText: null, before: null };
  if (previous === START) return { userText: '', before: START };
  const mine = previous.querySelector(`${SEL.userBubble} ${SEL.body}`);
  const earlier = mine ? rowBefore(doc, row, rows, 2) : previous;
  const raw = earlier && earlier !== START ? rawOf(earlier) : '';
  return {
    userText: mine?.textContent?.trim() ?? '',
    before: earlier === START ? START : raw ? textKey(raw) : null,
  };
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
    ...contextOf(doc, row, rows),
    raws,
    selected: slides.indexOf(active),
  };
}
