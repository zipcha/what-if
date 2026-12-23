import { describe, expect, it } from 'vitest';
import { bubble, lastAnswerRow, mount, narration, pastAnswerRow, userRow } from './fixtures';
import { START, textKey } from '../shared/room';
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
      userText: '질문1',
      before: null, // 0번 칸이 화면에 없다
      raws: ['@인물A: 대사1', '@인물A: 대사2'],
      selected: 0,
    });
  });

  it('칸 번호와 메시지 키가 바뀌어도 똑같이 읽는다', () => {
    mount(pastAnswerRow(5, 'message-a1', A), userRow(6, 'message-u1', '질문1'), lastAnswerRow(7, 'local-reply-1', [B], 0));
    const before = observe(document);
    expect(before?.before).toBe(textKey('대사1'));
    mount(pastAnswerRow(30, 'message-x', A), userRow(31, 'message-y', '질문1'), lastAnswerRow(32, 'message-z', [B], 0));
    expect(observe(document)).toEqual(before);
  });

  it('앞 답이 아직 후보를 갖고 있으면 고른 답을 앞의 글로 본다', () => {
    mount(lastAnswerRow(0, 'a1', [A, B], 1), userRow(1, 'u1', '질문1'), lastAnswerRow(2, 'a2', [A], 0));
    expect(observe(document)?.before).toBe(textKey('대사2'));
  });

  it('맨 앞의 답은 앞에 아무것도 없다고 읽고, 앞 행이 화면 밖이면 모른다고 읽는다', () => {
    mount(lastAnswerRow(0, 'a1', [A], 0));
    expect(observe(document)).toMatchObject({ userText: '', before: START });
    mount(lastAnswerRow(9, 'a1', [A], 0));
    expect(observe(document)).toMatchObject({ userText: null, before: null });
  });

  it('내 말 없이 답이 이어지면 앞의 내 메시지를 붙이지 않는다', () => {
    mount(userRow(1, 'message-u1', '질문1'), pastAnswerRow(2, 'message-a1', A), lastAnswerRow(3, 'message-a2', [B], 0));
    expect(observe(document)).toMatchObject({ userText: '', before: textKey('대사1') });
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
