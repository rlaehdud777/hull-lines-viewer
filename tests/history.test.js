const test = require('node:test');
const assert = require('node:assert/strict');
const { createHistory } = require('../src/history.js');

const builtin = { kind: '내장', label: 'offset-table.txt (내장)', table: { id: 'builtin' } };
const up = { kind: '업로드', label: 'other.csv', table: { id: 'other' } };
const empty = { kind: '빈 상태', label: '데이터: 불러온 파일 없음', table: null };

test('히스토리: 초기 상태가 없으면 뒤로가기 불가', () => {
  const h = createHistory();
  assert.equal(h.canBack(), false);
  assert.equal(h.back(), null);
});

test('히스토리: 파일 교체 후 뒤로가기 하면 직전 파일 상태로 돌아간다', () => {
  const h = createHistory();
  h.set(builtin);
  h.set(up);
  assert.equal(h.canBack(), true);
  assert.deepEqual(h.back(), builtin);
  assert.equal(h.canBack(), false);
});

test('히스토리: 비우기 → 직접 재업로드 → 뒤로가기 흐름', () => {
  const h = createHistory();
  h.set(builtin);
  h.set(empty);           // 현재 파일 비우기
  h.set(builtin);         // 같은 offset-table.txt를 다시 올림 (table 객체가 새로 만들어짐)
  assert.equal(h.current().kind, '내장');
  assert.deepEqual(h.back(), empty);
  assert.deepEqual(h.back(), builtin);
});

test('히스토리: 연속 뒤로가기는 쌓인 순서대로 되돌아간다', () => {
  const h = createHistory();
  const a = { kind: '내장', label: 'A', table: { id: 'a' } };
  const b = { kind: '업로드', label: 'B', table: { id: 'b' } };
  const c = { kind: '업로드', label: 'C', table: { id: 'c' } };
  h.set(a); h.set(b); h.set(c);
  assert.deepEqual(h.back(), b);
  assert.deepEqual(h.back(), a);
  assert.equal(h.back(), null);
});

test('히스토리: 같은 상태를 연속으로 set해도 스택에 쌓이지 않는다', () => {
  const h = createHistory();
  h.set(builtin);
  h.set(builtin);
  h.set(builtin);
  assert.equal(h.size(), 0);
});

test('히스토리: 같은 파일을 다시 올리면(table 객체가 새로 만들어져도) 중복으로 쌓이지 않는다', () => {
  const h = createHistory();
  h.set(builtin);
  h.set({ kind: '내장', label: builtin.label, table: { id: 'builtin-reparsed' } });
  assert.equal(h.size(), 0);
});

test('히스토리: 오류 파일은 호출자가 set하지 않으므로 스택이 늘지 않는다(잘못된 파일 시나리오)', () => {
  const h = createHistory();
  h.set(builtin);
  // 파싱 실패 시 set을 호출하지 않는 것이 규칙이므로 아무것도 하지 않음
  assert.equal(h.size(), 0);
  assert.equal(h.current().kind, '내장');
});

test('히스토리: 최대 단계(maxSize)를 넘으면 가장 오래된 항목부터 버린다', () => {
  const h = createHistory(3);
  for (let i = 0; i < 6; i++) h.set({ kind: '업로드', label: `f${i}`, table: { id: i } });
  assert.equal(h.size(), 3);
  assert.equal(h.back().label, 'f4');
  assert.equal(h.back().label, 'f3');
  assert.equal(h.back().label, 'f2');
  assert.equal(h.back(), null);
});
