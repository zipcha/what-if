// 대화방 URL은 `https://zeta-ai.io/{locale}/rooms/{roomId}` 형태다.
const ROOM_PATH = /^\/[^/]+\/rooms\/([^/]+)\/?$/;

/** 대화방 주소면 roomId를, 아니면 null을 돌려준다 */
export function roomOfUrl(url: string | undefined): string | null {
  if (!url || !URL.canParse(url)) return null;
  const { hostname, pathname } = new URL(url);
  if (hostname !== 'zeta-ai.io') return null;
  return ROOM_PATH.exec(pathname)?.[1] ?? null;
}
