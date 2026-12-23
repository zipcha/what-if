// 지도의 답들을 점으로 놓을 자리를 정하는 순수 함수. 왼쪽에서 오른쪽으로 한 턴에 한 칸씩 간다.
import { type Branch, depthOf, type Spot } from '../shared/tree';

/** 점 하나 = 답 하나 */
export type Dot = {
  /** 처음부터 이 답까지의 길. 같은 답이 다른 길에 있어도 겹치지 않는다 */
  key: string;
  spot: Spot;
  branch: Branch;
  col: number;
  /** 0 = 지금 이야기. 음수는 위, 양수는 아래 */
  lane: number;
  parent: Dot | null;
  now: boolean;
  /** 이 답 뒤로 더 간 턴 수 */
  depth: number;
};

type Start = { spot: Spot; branch: Branch; col: number; parent: Dot | null };

/** 같은 줄에서 곧게 이어질 답. 지금 이야기의 줄에는 지금 방의 답만 놓는다 */
function straightOn(spots: Spot[], here: boolean): Pick<Start, 'spot' | 'branch'> | null {
  for (const spot of spots) {
    if (here && !spot.onPath) continue;
    const branch = spot.branches.find((b) => b.state === (here ? 'here' : 'visited'));
    if (branch) return { spot, branch };
  }
  return null;
}

export function layoutMap(map: Spot[]): Dot[] {
  const dots: Dot[] = [];
  const used: Array<{ lane: number; from: number; to: number }> = [{ lane: 0, from: -Infinity, to: Infinity }];

  /** 가까운 줄부터 위, 아래 순서로 보고, 그 구간이 비어 있는 줄을 고른다 */
  const freeLane = (near: number, from: number, to: number): number => {
    for (let away = 1; ; away++) {
      for (const lane of [near - away, near + away]) {
        if (!used.some((u) => u.lane === lane && u.from <= to && from <= u.to)) return lane;
      }
    }
  };

  const place = (start: Start, here: boolean): void => {
    const line: Start[] = [];
    const sides: Start[] = [];
    const chain: Dot[] = [];
    let next: Start | null = start;
    while (next) {
      line.push(next);
      const { spot, branch, col, parent }: Start = next;
      const dot: Dot = {
        key: `${parent?.key ?? ''}/${spot.id}:${branch.candidate.id}`,
        spot,
        branch,
        col,
        lane: 0,
        parent,
        now: false,
        depth: depthOf(branch),
      };
      chain.push(dot);
      const on = straightOn(branch.next, here);
      for (const s of branch.next)
        for (const b of s.branches) if (b !== on?.branch) sides.push({ spot: s, branch: b, col: col + 1, parent: dot });
      next = on && { ...on, col: col + 1, parent: dot };
    }
    const end = chain[chain.length - 1];
    const lane = here ? 0 : freeLane(start.parent?.lane ?? 0, start.col - 1, end.col);
    if (!here) used.push({ lane, from: start.col - 1, to: end.col });
    for (const dot of chain) dot.lane = lane;
    if (here) end.now = true;
    dots.push(...chain);
    placeSides(sides);
  };

  /** 뒤에서 갈라진 길부터 안쪽 줄에 놓아야 선이 덜 엇갈린다. 같은 자리면 안 가 본 길을 위에 둔다 */
  const placeSides = (sides: Start[]): void => {
    const visited = (s: Start) => Number(s.branch.state === 'visited');
    for (const side of [...sides].sort((a, b) => b.col - a.col || visited(a) - visited(b))) place(side, false);
  };

  const first = straightOn(map, true);
  if (!first) return [];
  place({ ...first, col: 0, parent: null }, true);
  placeSides(first.spot.branches.filter((b) => b !== first.branch).map((branch) => ({ spot: first.spot, branch, col: 0, parent: null })));
  return dots;
}
