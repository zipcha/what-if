// 패널 화면 그리기. 대화 글은 textContent로만 넣는다 (HTML로 해석되지 않게).
import { toPieces } from '../shared/room';
import type { Candidate, Room, Turn } from '../shared/types';

export type Actions = {
  busy: boolean;
  onContinue(turn: Turn, candidate: Candidate): void;
};

/** 최근 턴부터. 고른 답밖에 없는 턴은 보여 줄 게 없다 */
export const turnsWithDiscarded = (room: Room): Turn[] => room.turns.filter((t) => t.candidates.length > 1).reverse();

export function renderTurns(room: Room, allRooms: Room[], actions: Actions): HTMLElement[] {
  return turnsWithDiscarded(room).map((turn) => {
    const section = el('section', 'turn');
    section.append(el('p', 'user', turn.userText ? `나: ${turn.userText}` : '(내 메시지 없음)'));
    for (const candidate of turn.candidates) section.append(answer(turn, candidate, allRooms, actions));
    return section;
  });
}

function answer(turn: Turn, candidate: Candidate, allRooms: Room[], actions: Actions): HTMLElement {
  const current = candidate.id === turn.selected;
  const card = el('article', current ? 'answer current' : 'answer');
  const used = allRooms.some((r) => r.origin?.turnId === turn.id && r.origin.candidateId === candidate.id);
  if (current) card.append(el('span', 'badge', '이 방에서 고른 답'));
  else if (used) card.append(el('span', 'badge', '전에 이어 간 답'));

  const details = el('details');
  const summary = el('summary');
  for (const piece of toPieces(candidate.raw)) {
    summary.append(piece.action ? el('em', '', piece.text) : document.createTextNode(piece.text));
  }
  details.append(summary);

  const row = el('div', 'actions');
  if (!current) row.append(button('이 답으로 이어 가기', '', actions.busy, () => actions.onContinue(turn, candidate)));
  card.append(details, row);
  return card;
}

function button(text: string, className: string, disabled: boolean, onClick: () => void): HTMLButtonElement {
  const b = el('button', className, text);
  b.type = 'button';
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
