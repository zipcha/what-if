# 아키텍처

- 기준 버전: 0.3.0 (2026-12-23)
- 근거: [PoC](poc.md), [결정 기록](decisions.md)

## 1. 한눈에 보기

서버가 없다. 크롬 확장의 네 조각이 브라우저 안에서만 움직인다.

```mermaid
flowchart TB
  subgraph tab[제타 탭]
    top["top<br/>바깥 화면 zeta-ai.io<br/>확인 창 누르기"]
    subgraph iframe["대화 iframe (frame.pingpong.ai)"]
      frame["frame<br/>답 읽기, 메뉴 열기, 답 바꾸기"]
    end
  end
  subgraph ext[확장]
    bg["background<br/>저장, 이어 가기 순서 진행"]
    panel["panel<br/>지도와 카드"]
    store[("chrome.storage.local")]
  end
  frame -->|읽은 답| bg
  bg -->|누를 것| frame
  bg -->|확인 창 누르기| top
  panel -->|이 길로 가기| bg
  bg <--> store
  store -->|바뀌면 다시 그리기| panel
```

## 2. 왜 네 조각인가

| 조각 | 코드 | 맡은 일 | 여기 있어야 하는 이유 |
|---|---|---|---|
| frame | `src/frame/` | 마지막 답의 후보 읽기, 앞 턴 찾기, 메뉴 열기, 답 바꾸기 | 대화가 다른 출처의 iframe 안에 있어서 바깥에서는 읽을 수 없다 |
| top | `src/top/` | "새로하기" 확인 창 누르기 | 이 확인 창만 iframe이 아니라 바깥 화면에 뜬다 |
| background | `src/background/` | 저장, 이어 가기의 순서 진행 | 방을 옮기면 iframe이 통째로 새로 생긴다. 순서를 끝까지 기억할 곳이 필요하다 |
| panel | `src/panel/` | 지도와 카드 그리기 | 제타 화면을 가리지 않고 옆에 띄운다 |
| (공용) | `src/shared/` | 자리 알아보기, 지도 만들기, 제타 선택자 | 화면과 상관없는 순수 함수라 따로 시험할 수 있다 |

## 3. 답 모으기

```mermaid
sequenceDiagram
  actor U as 사용자
  participant Z as 제타 화면
  participant F as frame
  participant B as background
  participant S as storage
  U->>Z: 답 재생성
  Z-->>F: 화면이 바뀜
  Note over F: 0.1초 모았다가 한 번 읽는다.<br/>쓰는 중이면 읽지 않는다
  F->>B: 이 방이 어디야? (iframe마다 한 번)
  B-->>F: 방 ID
  F->>B: 후보 전부, 고른 답, 내 메시지, 앞의 글
  B->>S: 저장된 방에 합치기
  Note over B: 바뀐 게 없으면 저장하지 않는다
```

iframe은 자기가 어느 방인지 모른다. 방을 옮기면 iframe이 새로 생기므로 처음 한 번만 물어보면 된다 (D8).

## 4. 이 길로 가기

```mermaid
sequenceDiagram
  actor U as 사용자
  participant P as panel
  participant B as background
  participant F as frame
  participant T as top
  U->>P: 이 길로 가기
  P->>B: 방, 자리, 고른 답
  B->>F: 그 자리를 찾아 "여기서부터 새로하기"
  Note over F: 글로 자리를 찾는다. 못 찾으면 멈춘다
  F-->>B: 메뉴를 눌렀음
  B->>T: 확인 창의 "새로하기"
  T-->>B: 새 방으로 옮겨짐 또는 거절됨
  Note over B: 새 방에 원래 방의 답 목록을 먼저 물려준다
  B->>F: (새 방) 마지막 답을 고른 답으로 바꾸기
  Note over F: 수정창의 원문이 읽은 글과 다르면 취소한다
  F-->>B: 저장함
  B->>F: 정말 바뀌었는지 확인
  Note over B: 화면이 그대로면 새로고침하고 다시 본다
  B-->>P: 성공 또는 멈춘 이유
```

순서에 이유가 있는 곳

- **물려주기가 바꾸기보다 먼저다.** 답 바꾸기가 실패해도 새 방은 이미 생겼다. 먼저 물려줘야 지도가 끊기지 않는다.
- **바꾼 뒤에 한 번 더 본다.** 저장됐는데 화면은 옛 글인 경우가 있었다.

## 5. 어디서 멈추고, 대화는 어떻게 되나

| 멈춘 곳 | 이유 코드 | 원래 대화 | 새 방 |
|---|---|---|---|
| 자리 찾기 | `turn-not-found` | 그대로 | 안 생김 |
| 메뉴 열기 | `menu-not-found` | 그대로 | 안 생김 |
| 확인 창 | `confirm-not-found`, `fork-refused` | 그대로 | 안 생김 |
| 방 옮기기 | `new-room-not-opened` | 그대로이거나 보관됨 | 확인하지 못함 |
| 답 바꾸기 | `new-room-not-ready`, `edit-not-opened`, `save-unavailable`, `format-mismatch` | 보관됨 | 생김. 원래 고른 답이 들어 있음 |
| 확인하기 | `not-applied` | 보관됨 | 생김. 바뀌었는지 모름 |

어느 경우에도 원래 대화를 지우거나 고치지 않는다. 코드마다 사용자에게 보여 줄 문구가 `src/panel/index.ts`에 있다.

## 6. 지도를 만드는 과정

```mermaid
flowchart LR
  A["저장된 방들"] -->|"buildMap<br/>같은 뿌리의 방만 겹치기"| B["갈림길 나무"]
  B -->|"layoutMap<br/>점의 칸과 줄 정하기"| C["점들의 자리"]
  C -->|renderGraph| D["선과 점"]
  C -->|renderCard| E["카드"]
```

- `buildMap`은 처음부터 길을 따라가며 겹친다. 앞에서 고른 답이 다르면 같은 말을 했어도 다른 자리다 (D12).
- `layoutMap`은 지금 이야기를 가운데 줄에 두고, 뒤에서 갈라진 길부터 가까운 줄에 놓는다. 선이 덜 엇갈린다.
- 앞의 두 단계는 화면을 모르는 순수 함수다. 화면을 두 번 갈아엎는 동안(D17, D18) `buildMap`의 겹치는 방법은 그대로였다.

## 7. 데이터의 경계

| 데이터 | 어디까지 가나 |
|---|---|
| 모은 답, 내 메시지 | 이 브라우저의 `chrome.storage.local` |
| 고른 답 | "이 길로 가기"를 누르면 제타의 수정창에 넣는다. 제타가 자기 서버에 저장한다 |
| 그 밖의 외부 전송 | 없음 |

## 8. 알려진 약점

| 약점 | 지금 하는 일 | 남은 것 |
|---|---|---|
| 제타 화면이 바뀌면 깨진다 | 선택자와 문구를 `zeta-map.ts`에 모았다. 못 찾으면 이유를 알린다 | 답 모으기가 멈춘 것은 알려 주지 않는다. 지도가 자라지 않는 것으로만 알 수 있다 |
| 저장 공간이 찰 수 있다 | 없음 | 답을 지우는 기능도, 저장에 실패했다는 안내도 없다 |
| 마지막 답의 후보로 갈 때도 새 방을 만든다 | 없음 | 제타의 `<` `>`로 넘기면 새 방이 필요 없다 |
| 이용약관 | 버튼을 눌렀을 때만 움직인다 | [PoC](poc.md) 5장 |
