const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseOffsetTable } = require('../src/parser.js');

const SAMPLE = path.join(__dirname, 'fixtures', 'offset-table.txt');
const sampleText = () => fs.readFileSync(SAMPLE, 'utf8');

test('주석(#)과 빈 줄을 무시하고 스테이션 25개, 수선 7개를 읽는다', () => {
  const table = parseOffsetTable(sampleText());
  assert.equal(table.stations.length, 25);
  assert.equal(table.waterlines.length, 7);
  assert.deepEqual(table.waterlines, [0, 1.3, 2.6, 3.9, 5.2, 6.5, 7.8]);
});

test('St 0.5 (X=2.43, Z=6.5)의 반폭은 3.27이다', () => {
  const table = parseOffsetTable(sampleText());
  const st = table.stations.find((s) => s.station === 0.5);
  assert.equal(st.position, 2.43);
  assert.equal(st.halfBreadths[table.waterlines.indexOf(6.5)], 3.27);
});

test('St 12는 X=58.38이며 8.13 → 8.12 → 8.15 값을 그대로 보존한다', () => {
  const table = parseOffsetTable(sampleText());
  const st = table.stations.find((s) => s.station === 12);
  assert.equal(st.position, 58.38);
  const i = table.waterlines.indexOf(5.2);
  assert.deepEqual(st.halfBreadths.slice(i, i + 3), [8.13, 8.12, 8.15]);
});

test('빈 파일은 한국어 오류를 던진다', () => {
  assert.throws(() => parseOffsetTable(''), /데이터가 없습니다/);
});

test('숫자가 빠진 행은 한국어 오류를 던진다', () => {
  const bad = '# 주석\nstation,position,0,1.3\n0,0.00,0.00,\n';
  assert.throws(() => parseOffsetTable(bad), /숫자/);
});

test('열 개수가 맞지 않는 행은 한국어 오류를 던진다', () => {
  const bad = 'station,position,0,1.3\n0,0.00,0.00,0.00,9.99\n';
  assert.throws(() => parseOffsetTable(bad), /열 개수/);
});
