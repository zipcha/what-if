import { describe, expect, it } from 'vitest';
import { bubble, lastAnswerRow, mount, narration, pastAnswerRow, userRow } from './fixtures';
import { makeTurnId } from '../shared/room';
import { observe, toRaw } from './read';

const A = bubble('인물A', '<p>대사1</p>');
const B = bubble('인물A', '<p>대사2</p>');

describe('toRaw', () => {
  it('말풍선과 해설을 제타 수정창의 원문 형식으로 바꾼다', () => {
    document.body.innerHTML = `<div id="s">${bubble('인물A', '<p><em>묘사1</em></p><p>대사1</p>')}${narration('<p><em>해설1</em></p>')}${bubble('인물B', '<p>대사2 <em>묘사2</em></p>')}</div>`;
    expect(toRaw(document.getElementById('s')!)).toBe('@인물A: *묘사1*\n\n대사1\n\n@: *해설1*\n\n@인물B: 대사2 *묘사2*');
  });
});

describe('observe', () => {
  it('마지막 응답의 후보를 전부 읽고 로딩 칸은 뺀다', () => {
    mount(userRow(1, 'message-u1', '질문1'), lastAnswerRow(2, 'message-a1', [A, B], 0));
    expect(observe(document)).toEqual({
      turnId: makeTurnId(2, '질문1'),
      index: 2,
      userText: '질문1',
      raws: ['@인물A: 대사1', '@인물A: 대사2'],
      selected: 0,
    });
  });

  it('새로하기나 새로고침으로 메시지 키가 바뀌어도 같은 자리로 본다', () => {
    mount(userRow(1, 'message-u1', '질문1'), lastAnswerRow(2, 'local-reply-1', [A], 0));
    const before = observe(document)?.turnId;
    mount(userRow(1, 'message-new', '질문1'), lastAnswerRow(2, 'message-a1', [A], 0));
    expect(observe(document)?.turnId).toBe(before);
  });

  it('생성 중이거나 로딩 칸을 보는 중이면 읽지 않는다', () => {
    mount(userRow(1, 'message-u1', '질문1'), lastAnswerRow(2, 'message-a1', [A, bubble('인물A', '쓰다 만')], 1, true));
    expect(observe(document)).toBeNull();
    mount(userRow(1, 'message-u1', '질문1'), lastAnswerRow(2, 'message-a1', [A], 1));
    expect(observe(document)).toBeNull();
  });

  it('마지막이 후보 없는 응답이면 읽지 않는다', () => {
    mount(pastAnswerRow(2, 'message-a1', A));
    expect(observe(document)).toBeNull();
  });
});
