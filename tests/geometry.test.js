const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseOffsetTable } = require('../src/parser.js');
const { buttockLine, interpolateZ } = require('../src/geometry.js');

const table = parseOffsetTable(
  fs.readFileSync(path.join(__dirname, 'fixtures', 'offset-table.txt'), 'utf8'),
);
const st = (n) => table.stations.find((s) => s.station === n);

test('St 0.5 버턱선 Y=2.0 절단 시 Z ≈ 5.578 (선형 보간)', () => {
  const z = interpolateZ(st(0.5).halfBreadths, table.waterlines, 2.0);
  assert.ok(Math.abs(z - 5.578) < 0.001, `got ${z}`);
});

test('St 1 버턱선 Y=2.0 절단 시 Z ≈ 4.894 (선형 보간)', () => {
  const z = interpolateZ(st(1).halfBreadths, table.waterlines, 2.0);
  assert.ok(Math.abs(z - 4.894) < 0.001, `got ${z}`);
});

test('St 12 미세 역전 구간(8.13→8.12→8.15)에서도 NaN 없이 점을 만든다', () => {
  const pts = buttockLine(table, 2.0);
  assert.ok(pts.length > 0);
  for (const p of pts) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), JSON.stringify(p));
  }
});

test('St 12 Y=8.13 절단은 역전 구간에서 깨지지 않는다', () => {
  const pts = buttockLine(table, 8.13);
  assert.ok(pts.every((p) => Number.isFinite(p.z)));
});

test('버턱선 점들은 스테이션 X 위치(position) 기준이다', () => {
  const pts = buttockLine(table, 2.0);
  const xs = new Set(table.stations.map((s) => s.position));
  for (const p of pts) assert.ok(xs.has(p.x), `x=${p.x}`);
});

test('반폭이 해당 수선 범위를 벗어나면 교차점이 없다 (Y=9 → 빈 결과)', () => {
  const pts = buttockLine(table, 9);
  assert.equal(pts.length, 0);
});
