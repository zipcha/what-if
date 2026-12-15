import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeTurnId } from '../shared/room';
import { confirmFork } from '../top/confirm';
import { openFork, replaceLast, verifyLast } from './act';
import { bubble, lastAnswerRow, mount, pastAnswerRow, userRow } from './fixtures';

const A = bubble('인물A', '<p>대사1</p>');
const RAW_B = '@인물A: 대사2';

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}; // jsdom에는 없다
});

describe('openFork', () => {
  const rows = () => [userRow(1, 'message-u1', '질문1'), pastAnswerRow(2, 'message-a1', A), userRow(3, 'message-u2', '질문2')];

  it('그 응답의 메뉴를 열고 "여기서부터 새로하기"만 누른다', async () => {
    mount(...rows());
    const clicked: string[] = [];
    document.querySelector('[data-index="2"]')!.addEventListener('contextmenu', () => {
      const ul = document.createElement('ul');
      ul.innerHTML = '<li><button>복사</button></li><li><button>여기서부터 새로하기</button></li><li><button>삭제</button></li>';
      ul.addEventListener('click', (e) => clicked.push((e.target as Element).textContent!));
      document.body.append(ul);
    });
    expect(await openFork(document, 2, makeTurnId(2, '질문1'))).toEqual({ ok: true });
    expect(clicked).toEqual(['여기서부터 새로하기']);
  });

  it('그 자리의 대화가 바뀌었으면 메뉴를 열지 않는다', async () => {
    mount(...rows());
    const opened = vi.fn();
    document.addEventListener('contextmenu', opened, { once: true });
    expect(await openFork(document, 2, makeTurnId(2, '예전 질문'))).toEqual({ ok: false, reason: 'turn-changed' });
    expect(opened).not.toHaveBeenCalled();
  });
});

describe('replaceLast', () => {
  /** 수정 버튼을 누르면 원문이 채워진 수정창이 열리는 제타를 흉내 낸다 */
  function setup(original: string) {
    mount(userRow(1, 'message-u1', '질문1'), lastAnswerRow(2, 'message-a1', [A], 0));
    const area = document.querySelector('textarea')!;
    const saved: string[] = [];
    let seenByReact = '';
    area.addEventListener('input', () => (seenByReact = area.value));
    document.querySelector('[aria-label="Edit message"]')!.addEventListener('click', () => {
      area.value = original;
      const bar = document.createElement('div');
      bar.innerHTML = '<button aria-label="Cancel editing"></button><button aria-label="Save edit"></button>';
      bar.children[0].addEventListener('click', () => bar.remove());
      bar.children[1].addEventListener('click', () => {
        saved.push(seenByReact);
        document.querySelector('.swiper-slide-active .chat')!.innerHTML = '<p>대사2</p>';
        bar.remove();
      });
      document.body.append(bar);
    });
    return saved;
  }

  it('버린 답으로 바꿔 저장한다', async () => {
    const saved = setup('@인물A: 대사1');
    expect(await replaceLast(document, 2, RAW_B)).toEqual({ ok: true });
    expect(saved).toEqual([RAW_B]);
    expect(await verifyLast(document, 2, RAW_B, 0)).toEqual({ ok: true });
  });

  it('읽은 글이 제타 원문과 다르면 저장하지 않고 수정창을 닫는다', async () => {
    const saved = setup('@인물A: **대사1**');
    expect(await replaceLast(document, 2, RAW_B)).toEqual({ ok: false, reason: 'format-mismatch' });
    expect(saved).toEqual([]);
    expect(document.querySelector('[aria-label="Save edit"]')).toBeNull();
  });

  it('바뀌지 않았으면 확인에 실패한다', async () => {
    setup('@인물A: 대사1');
    expect(await verifyLast(document, 2, RAW_B, 0)).toEqual({ ok: false, reason: 'not-applied' });
  });
});

describe('confirmFork', () => {
  it('"취소"와 나란히 있는 "새로하기"를 누른다', async () => {
    document.body.innerHTML = '<button>취소</button><button>새로하기</button>';
    document.querySelectorAll('button')[1].addEventListener('click', () => history.pushState({}, '', '/ko/rooms/new'));
    expect(await confirmFork(document, 0, 0)).toEqual({ ok: true });
  });

  it('제타가 거절하면 끝까지 기다리지 않고 알린다', async () => {
    document.body.innerHTML = '<button>취소</button><button>새로하기</button><p></p>';
    document.querySelectorAll('button')[1].addEventListener('click', () => {
      document.querySelector('p')!.textContent = '새로하기에 실패했어요';
    });
    expect(await confirmFork(document, 0, 0)).toEqual({ ok: false, reason: 'fork-refused' });
  });

  it('확인 창이 아니면 누르지 않는다', async () => {
    document.body.innerHTML = '<button>새로하기</button>';
    expect(await confirmFork(document, 0)).toEqual({ ok: false, reason: 'confirm-not-found' });
  });
});
