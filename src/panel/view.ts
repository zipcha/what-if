// 지도 그리기. 대화 글은 textContent로만 넣는다 (HTML로 해석되지 않게).
import { toPieces } from '../shared/room';
import { type Branch, currentPath, depthOf, type Spot } from '../shared/tree';

export type Actions = {
  busy: boolean;
  /** 펼쳐 둔 길 (keyOf) */
  open: string | null;
  onToggle(key: string): void;
  onGo(spot: Spot, branch: Branch): void;
};

const keyOf = (spot: Spot, branch: Branch) => `${spot.id}|${branch.candidate.id}`;

/** 처음부터 지금까지를 위에서 아래로. 갈림이 없는 구간은 한 줄로 접는다 */
export function renderMap(map: Spot[], actions: Actions): HTMLElement[] {
  const path = currentPath(map);
  const items: HTMLElement[] = [];
  let straight = 0;
  const flush = () => {
    if (straight > 0) items.push(el('li', 'straight', `${straight}턴`));
    straight = 0;
  };
  path.forEach((spot, i) => {
    const now = i === path.length - 1;
    if (spot.branches.length === 1 && !now) {
      straight++;
      return;
    }
    flush();
    items.push(renderSpot(spot, i === 0, now, actions));
  });
  return items;
}

function renderSpot(spot: Spot, first: boolean, now: boolean, actions: Actions): HTMLElement {
  const item = el('li', now ? 'spot now' : 'spot');
  if (now) item.append(el('span', 'badge', '지금 여기'));
  item.append(el('p', 'user', plain(spot.userText) || (first ? '이야기의 시작' : '이어진 이야기')));
  const here = spot.branches.find((b) => b.state === 'here');
  if (here) item.append(el('p', 'taken', textOf(here)));
  const others = spot.branches.filter((b) => b.state !== 'here');
  // 안 가 본 길이 먼저 눈에 들어오게 앞에 둔다
  others.sort((a, b) => Number(a.state === 'visited') - Number(b.state === 'visited'));
  for (const branch of others) item.append(renderBranch(spot, branch, actions));
  return item;
}

function renderBranch(spot: Spot, branch: Branch, actions: Actions): HTMLElement {
  const key = keyOf(spot, branch);
  const open = actions.open === key;
  const visited = branch.state === 'visited';
  const box = el('div', `branch ${branch.state}`);

  const head = el('button', 'head');
  head.type = 'button';
  head.dataset.key = key;
  head.setAttribute('aria-expanded', String(open));
  const depth = depthOf(branch);
  head.append(
    el('span', 'state', visited ? (depth > 0 ? `가 본 길 · ${depth}턴 더 감` : '가 본 길') : '안 가 본 길'),
    el('span', 'peek', textOf(branch)),
  );
  head.addEventListener('click', () => actions.onToggle(key));
  box.append(head);
  if (!open) return box;

  const text = el('p', 'full');
  for (const piece of toPieces(branch.candidate.raw)) {
    text.append(piece.action ? el('em', '', piece.text) : document.createTextNode(piece.text));
  }
  const go = el('button', 'go', visited ? '여기서 새로 갈라지기' : '이 길로 가기');
  go.type = 'button';
  go.disabled = actions.busy;
  go.addEventListener('click', () => actions.onGo(spot, branch));
  box.append(text, go);
  if (visited) box.append(el('p', 'note', '전에 하던 대화를 그대로 이어 가려면 제타의 ☰ 메뉴 → 이어하기에서 여세요.'));
  return box;
}

const textOf = (branch: Branch) => plain(branch.candidate.raw);

/** 한 줄로 보여 줄 글. 묘사 표시(*)와 이름표를 뺀다 */
const plain = (raw: string) =>
  toPieces(raw)
    .map((p) => p.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
