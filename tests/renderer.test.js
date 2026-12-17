const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseOffsetTable } = require('../src/parser.js');
const { renderBodyPlan, renderHalfBreadthPlan, renderProfilePlan, fitAxes } = require('../src/renderer.js');
const { buttockRuns } = require('../src/geometry.js');

const table = parseOffsetTable(
  fs.readFileSync(path.join(__dirname, 'fixtures', 'offset-table.txt'), 'utf8'),
);
const count = (svg, re) => (svg.match(re) || []).length;

test('fitAxes: 1:1 옵션이 켜지면 X/Y 축 배율이 같다', () => {
  const ax = fitAxes([0, 97.3], [0, 8.6], { left: 0, top: 0, width: 800, height: 400 }, true);
  assert.ok(Math.abs(ax.scale.x - ax.scale.y) < 1e-9);
});

test('fitAxes: 1:1 옵션이 꺼지면 축 배율이 달라도 된다', () => {
  const ax = fitAxes([0, 97.3], [0, 8.6], { left: 0, top: 0, width: 800, height: 400 }, false);
  assert.ok(ax.scale.x !== ax.scale.y);
});

test('Body Plan 기본 모드: 스테이션 25개가 좌(후부)/우(전부) 한쪽씩 그려지고 CL 라벨이 있다', () => {
  const svg = renderBodyPlan(table, { symmetric: false });
  assert.match(svg, /^<svg/);
  assert.equal(count(svg, /class="station"/g), 25);
  assert.match(svg, /CL/);
  assert.match(svg, /후부/);
  assert.match(svg, /전부/);
});

test('Body Plan 기본 모드: 후부(St 0~10)는 CL 왼쪽, 전부(St 10~20)는 CL 오른쪽에 그려진다', () => {
  const svg = renderBodyPlan(table, { symmetric: false });
  const cx = Number(svg.match(/class="cl-line" x1="([\d.]+)"/)[1]); // CL(Y=0)의 X 픽셀
  const xsOf = (st) => {
    const m = svg.match(new RegExp(`data-station="${st}"[^]*?d="([^"]+)"`));
    assert.ok(m, `station ${st} path 없음`);
    return [...m[1].matchAll(/[ML]([\d.-]+),/g)].map((v) => Number(v[1]));
  };
  for (const st of [0, 5, 10]) for (const x of xsOf(st)) assert.ok(x <= cx + 0.01, `St ${st} 후부가 CL 오른쪽: ${x} > ${cx}`);
  for (const st of [11, 15, 20]) for (const x of xsOf(st)) assert.ok(x >= cx - 0.01, `St ${st} 전부가 CL 왼쪽: ${x} < ${cx}`);
});

test('Body Plan 기본 모드에서 방향 라벨이 차트 바깥 위쪽에 있어 곡선과 겹치지 않는다', () => {
  const svg = renderBodyPlan(table, { symmetric: false });
  const m = svg.match(/y="(\d+)"[^>]*>← 후부/);
  assert.ok(m, '후부 라벨 없음');
  assert.ok(Number(m[1]) < 30, `라벨 y=${m[1]} (박스 상단 30 이상이면 곡선과 겹침)`);
});

test('Body Plan 대칭 모드: 같은 스테이션이 좌우 대칭으로 50개 그려진다', () => {
  const svg = renderBodyPlan(table, { symmetric: true });
  assert.equal(count(svg, /class="station"/g), 50);
});

test('Half Breadth Plan: 수선 7개 곡선과 범례 7개', () => {
  const svg = renderHalfBreadthPlan(table, { symmetric: false, equal: false });
  assert.equal(count(svg, /class="wl-curve"/g), 7);
  assert.equal(count(svg, /class="legend-wl"/g), 7);
});

test('Half Breadth Plan 대칭 모드: 곡선은 14개로 늘고 범례는 7개 유지', () => {
  const svg = renderHalfBreadthPlan(table, { symmetric: true, equal: false });
  assert.equal(count(svg, /class="wl-curve"/g), 14);
  assert.equal(count(svg, /class="legend-wl"/g), 7);
});

test('Profile Plan: 기본 버턱선 Y=1,2,4,6,7.5,8 여섯 개가 그려지고 계산 방식 안내가 있다', () => {
  const svg = renderProfilePlan(table, {});
  assert.equal(count(svg, /class="buttock"/g), 6);
  assert.equal(count(svg, /class="legend-buttock"/g), 6);
  assert.match(svg, /선형 보간/);
});

test('Profile Plan: 스테이션 위치(X=position) 눈금에 St 12 / 58.38이 표시된다', () => {
  const svg = renderProfilePlan(table, {});
  assert.match(svg, />St 12</);
  assert.match(svg, />58\.38</);
});

test('Profile Plan: 특정 Y만 선택하면 그 개수만 그린다', () => {
  const svg = renderProfilePlan(table, { ys: [2, 8] });
  assert.equal(count(svg, /class="buttock"/g), 2);
});

test('Half Breadth Plan: 방향 설명은 St 0이 선미(후부), St 20이 선수(전부)로 적는다', () => {
  const svg = renderHalfBreadthPlan(table, { symmetric: false, equal: false });
  assert.match(svg, /선미\(X=0, St 0\)/);
  assert.match(svg, /선수\(X=97\.3, St 20\)/);
  assert.doesNotMatch(svg, /선수\(X=0/, '선수/선미를 반대로 적으면 안 됨');
});

test('스테이션 라벨: 위치 값(position)이 모든 스테이션에 함께 표시된다 (예: 58.38)', () => {
  const svg = renderProfilePlan(table, {});
  const posLabels = (svg.match(/class="pos-label"[^>]*>[\d.]+</g) || []).length;
  assert.equal(posLabels, 25, `위치 라벨 ${posLabels}개 (25 기대)`);
  assert.match(svg, />58\.38</);
});

test('Half Breadth Plan: Y축 눈금 숫자가 표시된다', () => {
  const svg = renderHalfBreadthPlan(table, { symmetric: false, equal: false });
  assert.ok(count(svg, /font-size="10">[\d.]+</g) >= 3);
});

test('Profile Plan 버턱선 Y=2는 선수·선미 두 조각으로 나뉘고, 각 조각은 선으로 이어진다', () => {
  const svg = renderProfilePlan(table, { ys: [2] });
  const paths = svg.match(/class="buttock-seg" d="([^"]+)"/g) || [];
  assert.equal(paths.length, 2, `조각 수 ${paths.length} (2 기대: 선수쪽, 선미쪽)`);
  for (const p of paths) assert.ok((p.match(/L/g) || []).length >= 1, '점 1개짜리 조각 발견');
});

test('버턱선 Y=8.2 평행중부: 평탄 구간은 세로 선분(run 2점)으로, X는 해당 스테이션 position', () => {
  const { runs } = buttockRuns(table, 8.2);
  const vertical = runs.filter((r) => r.length === 2 && r[0].station === r[1].station);
  const st8 = vertical.find((r) => r[0].station === 8);
  assert.ok(st8, '스테이션 8 세로 선분 없음');
  assert.equal(st8[0].x, 38.92);
  assert.equal(st8[0].z, 3.9);
  assert.equal(st8[1].z, 7.8);
});

test('Profile Plan 평행중부 Y=8.2: 평탄 구간은 점이 아니라 세로 선분으로 그린다', () => {
  const svg = renderProfilePlan(table, { ys: [8.2] });
  assert.equal(count(svg, /class="buttock-mark"/g), 0, '평탄 구간이 점으로 찍힘');
  assert.ok(count(svg, /class="buttock-seg"/g) >= 5, '선 조각이 부족함');
});

test('Profile Plan St 12 Y=8.13의 두 교차점이 모두 표시된다', () => {
  const svg = renderProfilePlan(table, { ys: [8.13] });
  assert.ok(count(svg, /class="buttock-mark"/g) >= 2);
});

test('모든 도면 출력에 NaN/undefined가 없다', () => {
  for (const svg of [
    renderBodyPlan(table, { symmetric: true }),
    renderHalfBreadthPlan(table, { symmetric: true, equal: true }),
    renderProfilePlan(table, { ys: [1, 2, 4, 6, 7.5, 8, 8.13] }),
  ]) {
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  }
});
