const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBreadthList } = require('../src/geometry.js');

test('버턱선 Y 입력: 쉼표·공백으로 구분하고 소수 3자리(8.125)까지 허용한다', () => {
  assert.deepEqual(parseBreadthList('1, 2, 8.125', 8.2), [1, 2, 8.125]);
  assert.deepEqual(parseBreadthList('8.13 7.5', 8.2), [7.5, 8.13]);
});

test('버턱선 Y 입력: 숫자가 아니면 한국어 오류', () => {
  assert.throws(() => parseBreadthList('abc', 8.2), /올바른 Y값/);
});

test('버턱선 Y 입력: 소수 4자리 이상은 거부한다', () => {
  assert.throws(() => parseBreadthList('8.1255', 8.2), /소수점 3자리/);
});

test('버턱선 Y 입력: 최대 반폭(8.20)을 넘으면 거부한다', () => {
  assert.throws(() => parseBreadthList('9', 8.2), /최대 반폭/);
});

test('버턱선 Y 입력: 0 이하는 거부한다', () => {
  assert.throws(() => parseBreadthList('0', 8.2), /0보다/);
});

test('버턱선 Y 입력: 중복 값은 거부한다', () => {
  assert.throws(() => parseBreadthList('2, 2', 8.2), /중복/);
});

test('버턱선 Y 입력: 빈 입력은 거부한다', () => {
  assert.throws(() => parseBreadthList('  ', 8.2), /하나 이상/);
});
