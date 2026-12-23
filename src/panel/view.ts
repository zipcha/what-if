// 지도와 카드 그리기. 대화 글은 textContent로만 넣는다 (HTML로 해석되지 않게).
import { START, toPieces } from '../shared/room';
import type { Dot } from './layout';

const GAP_X = 48;
/** 갈라지는 칸은 점 아래에 대사를 적을 만큼 넓게 둔다. panel.html의 .line 너비보다 커야 한다 */
const FORK_X = 116;
const GAP_Y = 64;
const PAD = 30;
/** 맨 오른쪽과 맨 아래 점의 대사가 들어갈 자리 */
const LINE_PAD = 60;
const LINE_HEIGHT = 16;
/** 갈라지는 선의 모서리 둥글기 */
const ROUND = 14;

export type DotActions = {
  /** 카드로 보고 있는 점 */
  shown: string | null;
  onHover(key: string): void;
  onPick(key: string): void;
};

/** 왼쪽에서 오른쪽으로 뻗는 길. 선은 SVG로, 점은 키보드로도 고를 수 있게 버튼으로 그린다 */
export function renderGraph(dots: Dot[], actions: DotActions): HTMLElement {
  const box = el('div', 'graph');
  if (dots.length === 0) return box;
  const lanes = dots.map((d) => d.lane);
  const top = Math.min(...lanes);
  // 첫 점의 왼쪽에 한 칸을 비워 앞선 이야기에서 이어져 오는 선을 그린다
  const forks = new Set(dots.filter(isFork).map((d) => d.col));
  const xs = [PAD];
  for (let col = 0; col <= Math.max(...dots.map((d) => d.col)); col++) xs.push(xs[col] + (forks.has(col) ? FORK_X : GAP_X));
  const x = (col: number) => xs[col + 1];
  const y = (lane: number) => PAD + (lane - top) * GAP_Y;
  const width = xs[xs.length - 1] + LINE_PAD;
  const height = y(Math.max(...lanes)) + PAD + LINE_HEIGHT;
  box.style.width = `${width}px`;
  box.style.height = `${height}px`;

  const svg = svgEl('svg', { width, height, 'aria-hidden': 'true' });
  // 지금 이야기의 선이 맨 위에 오게 마지막에 그린다
  for (const dot of [...dots].sort((a, b) => Number(a.lane === 0) - Number(b.lane === 0))) {
    const from: [number, number] = [x(dot.col - 1), y(dot.parent?.lane ?? 0)];
    const lead = dot.lane === 0 && !dot.parent;
    svg.append(svgEl('path', { d: road(from, [x(dot.col), y(dot.lane)]), class: `road ${lead ? 'lead' : dot.branch.state}` }));
  }
  box.append(svg);

  for (const dot of dots) {
    const button = el('button', `dot ${dot.now ? 'now' : dot.branch.state}${dot.spot.onPath ? '' : ' far'}`);
    button.type = 'button';
    button.dataset.key = dot.key;
    button.style.left = `${x(dot.col)}px`;
    button.style.top = `${y(dot.lane)}px`;
    button.setAttribute('aria-label', `${labelOf(dot)}, ${lineOf(dot)}`);
    button.setAttribute('aria-pressed', String(dot.key === actions.shown));
    if (isFork(dot)) button.append(el('span', 'line', lineOf(dot)));
    button.addEventListener('pointerenter', () => actions.onHover(dot.key));
    button.addEventListener('focus', () => actions.onHover(dot.key));
    button.addEventListener('click', () => actions.onPick(dot.key));
    box.append(button);
  }
  return box;
}

/** 다른 답과 견줄 점인가. 이런 점에만 대사를 적어 어떤 장면에서 갈라졌는지 알아보게 한다 */
const isFork = (dot: Dot) => dot.spot.branches.length > 1 || dot.lane !== (dot.parent?.lane ?? 0);

/** 같은 줄이면 곧은 선, 다른 줄이면 가운데에서 둥글게 꺾어 올라가거나 내려간다 */
function road([x0, y0]: [number, number], [x1, y1]: [number, number]): string {
  if (y0 === y1) return `M${x0} ${y0}H${x1}`;
  const mid = (x0 + x1) / 2;
  const turn = y1 > y0 ? ROUND : -ROUND;
  return `M${x0} ${y0}H${mid - ROUND}Q${mid} ${y0} ${mid} ${y0 + turn}V${y1 - turn}Q${mid} ${y1} ${mid + ROUND} ${y1}H${x1}`;
}

export type CardActions = { busy: boolean; onGo(dot: Dot): void };

/** 고른 점의 답과, 거기서 할 수 있는 일 */
export function renderCard(dot: Dot, actions: CardActions): HTMLElement {
  const card = el('article', `card ${dot.now ? 'now' : dot.branch.state}`);
  card.append(el('p', 'state', labelOf(dot)));
  card.append(el('p', 'user', plain(dot.spot.userText) || (dot.spot.before === START ? '이야기의 시작' : '이어진 이야기')));

  const text = el('p', 'full');
  for (const piece of toPieces(dot.branch.candidate.raw)) {
    text.append(piece.action ? el('em', '', piece.text) : document.createTextNode(piece.text));
  }
  card.append(text);

  if (dot.branch.state === 'here') return card;
  const visited = dot.branch.state === 'visited';
  if (!dot.spot.onPath) {
    card.append(
      el('p', 'note', `${visited ? '다른 대화에서 지나온 답이에요.' : '다른 대화에서 고르지 않은 답이에요.'} 제타의 ☰ 메뉴 → 이어하기에서 그 대화를 열면 이어 갈 수 있어요.`),
    );
    return card;
  }
  const go = el('button', 'go', visited ? '이 답부터 다시 해 보기' : '이 길로 가기');
  go.type = 'button';
  go.disabled = actions.busy;
  go.addEventListener('click', () => actions.onGo(dot));
  card.append(go, el('p', 'note', '이 답 바로 뒤부터 새 대화방에서 이어져요. 지금 대화는 사라지지 않고 제타의 ☰ 메뉴 → 이어하기에 남아요.'));
  return card;
}

function labelOf(dot: Dot): string {
  if (dot.now) return '지금 여기';
  if (dot.branch.state === 'here') return '지나온 길';
  if (dot.branch.state === 'unvisited') return '안 가 본 길';
  return dot.depth > 0 ? `가 본 길 · ${dot.depth}턴 더 감` : '가 본 길';
}

/** 지도의 좁은 자리에 보이는 글자 수. 여기까지 같으면 같은 줄로 본다 */
const SEEN = 8;

/**
 * 점을 구분할 한 줄. 지도와 화면 읽기 프로그램에 쓴다.
 * 재생성한 답은 같은 대사로 시작하는 일이 많아서, 옆의 답에 없는 첫 대사를 고른다. 대사가 모두 같으면 묘사에서 찾는다.
 */
function lineOf(dot: Dot): string {
  const beside = (dot.parent ? dot.parent.branch.next : [dot.spot])
    .flatMap((s) => s.branches)
    .filter((b) => b !== dot.branch)
    .flatMap((b) => [...linesOf(b.candidate.raw, false), ...linesOf(b.candidate.raw, true)]);
  const taken = new Set(beside.map((line) => line.slice(0, SEEN)));
  const lines = [...linesOf(dot.branch.candidate.raw, false), ...linesOf(dot.branch.candidate.raw, true)];
  return lines.find((line) => !taken.has(line.slice(0, SEEN))) ?? lines[0] ?? plain(dot.branch.candidate.raw);
}

/** 답의 대사(action=false)나 묘사(true)를 줄로 나눈다. 문장 부호뿐인 줄은 뺀다 */
const linesOf = (raw: string, action: boolean): string[] =>
  toPieces(raw)
    .filter((piece) => piece.action === action)
    .flatMap((piece) => piece.text.split('\n'))
    .map((line) => line.trim())
    .filter((line) => /[\p{L}\p{N}]/u.test(line));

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

function svgEl(tag: string, attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}
