# 데이터와 메시지

- 기준 버전: 0.3.3, 저장 형식 3
- 코드: `src/shared/types.ts`, `src/shared/room.ts`, `src/shared/protocol.ts`

## 1. 저장하는 것

전부 `chrome.storage.local`에 둔다.

| 키 | 값 |
|---|---|
| `room:{방 ID}` | 방 하나 (`Room`) |
| `version` | 저장 형식의 번호. 지금은 3 |
| `backup:v2` | 형식 3으로 옮기기 전의 방들. 옮길 것이 있었을 때만 생긴다 |

```mermaid
erDiagram
  Room ||--o{ Turn : "turns"
  Turn ||--|{ Candidate : "candidates"
  Room |o--o{ Room : "origin (어디서 갈라졌나)"
  Room {
    string id
    string[] path "지금 이어진 자리들의 순서"
    object origin "원래 방, 자리, 고른 답"
  }
  Turn {
    string id
    string userText "바로 앞의 내 메시지"
    string before "그 앞의 글에서 만든 값"
    string selected "지금 고른 답"
  }
  Candidate {
    string id "글에서 만든 값"
    string raw "제타 수정창의 원문"
    number createdAt
  }
```

`turns`와 `path`를 나눈 이유: `turns`에는 본 자리를 전부 남기고, `path`에는 지금 이어져 있는 자리만 적는다. 제타에서 뒤 대화를 지워도 모은 답을 잃지 않으면서 지도에서는 뺄 수 있다.

## 2. 같은 자리인지 알아보는 규칙

제타는 믿을 만한 번호를 주지 않는다.

| 후보 | 못 쓰는 이유 |
|---|---|
| 칸 번호 `data-index` | 긴 방에서 바뀐다 |
| 메시지 키 `data-key` | 새 방에서는 전부 새로 생긴다. 방금 만들어진 답은 임시 키다 |
| 답의 ID | 화면에 없다 |

그래서 글로 알아본다. 위에서부터 차례로 본다.

1. 저장된 답과 **하나라도 같은 답**이 있으면 같은 자리다.
2. 없으면 **앞의 글과 내 메시지**가 모두 같은 자리를 찾는다. 답을 수정해서 글이 바뀐 경우다.
3. 그래도 없으면 새 자리다.

글을 견줄 때는 띄어쓰기, 묘사 표시(`*`), 이름표(`@이름: `)의 차이를 무시한다 (`textKey`).

## 3. 저장 규칙

| 규칙 | 이유 |
|---|---|
| 한 번 저장한 답은 지우지 않는다 | 제타 화면에서 곧 사라지고 다시 볼 수 없다 |
| 읽은 자리 뒤에 있던 자리는 `path`에서 뺀다 | 읽는 것은 늘 마지막 답이다. 뒤에 있던 것은 지워진 대화다 |
| 새 방은 갈라진 자리까지의 답을 물려받는다 | 원래 방은 보관돼서, 다음 갈림은 새 방에서 해야 한다 |
| 쓰기는 한 줄로 세운다 | 동시에 쓰다가 서로 덮어쓰지 않게 한다 |

## 4. 조각끼리 주고받는 메시지

| 메시지 | 방향 | 담는 것 | 답 |
|---|---|---|---|
| `zbm:which-room` | frame → background | 없음 | 방 ID 또는 `null` |
| `zbm:observed` | frame → background | 방 ID, 읽은 답들 | 없음 |
| `zbm:continue` | panel → background | 탭, 방, 자리, 고른 답의 ID | `Result` |
| `zbm:frame:open-fork` | background → frame | 방 ID, 내 메시지, 앞의 글, 지금 고른 답 | `Result` |
| `zbm:top:confirm-fork` | background → top | 없음 | `Result` |
| `zbm:frame:replace` | background → frame | 방 ID, 원래 답, 새 답 | `Result` |
| `zbm:frame:verify` | background → frame | 방 ID, 새 답 | `Result` |

`Result`는 `{ ok: true }` 또는 `{ ok: false, reason }`이다. `reason`의 뜻은 [아키텍처](architecture.md) 5장에 있다.

background가 보낸 메시지는 탭 안의 모든 조각이 받는다. 그래서 frame은 방 ID가 자기 것과 같을 때만 대답한다. 방을 옮기는 순간 옛 방의 iframe이 대신 대답하는 일을 막는다.

## 5. 형식이 바뀐 과정

| 형식 | 버전 | 자리를 알아본 방법 | 바꾼 이유 |
|---|---|---|---|
| 1 | 0.1.0 | 메시지 키 | 새 방에서 키가 전부 바뀐다 (D7) |
| 2 | 0.1.1~0.2.0 | 칸 번호 + 내 메시지 | 긴 방에서 번호가 바뀐다 (D16) |
| 3 | 0.2.1~ | 답의 글, 앞의 글 | |

형식 2는 처음 실행할 때 한 번 옮긴다. 형식 1은 더 읽지 않는다.
