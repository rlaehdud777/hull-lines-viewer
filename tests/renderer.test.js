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
const MAJOR = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];
const majorLabels = (svg) =>
  [...svg.matchAll(/class="st-label"[^>]*>St ([\d.]+)</g)].map((m) => Number(m[1])).sort((a, b) => a - b);

// ── fitAxes (비율·중앙 배치) ─────────────────────────────────────
test('fitAxes: 1:1 옵션이 켜지면 X/Y 배율이 같고 박스가 가운데 맞춰진다', () => {
  const box = { left: 0, top: 0, width: 800, height: 400 };
  const ax = fitAxes([0, 97.3], [0, 9], box, true);
  assert.ok(Math.abs(ax.scale.x - ax.scale.y) < 1e-9);
  assert.ok(ax.box.width <= box.width && ax.box.height <= box.height);
  assert.ok(Math.abs(ax.box.left - (box.width - ax.box.width) / 2) < 1e-9);
});

test('fitAxes: 1:1을 끄면 세로가 확대되고(stretch > 1) 그 사실을 알 수 있다', () => {
  const ax = fitAxes([0, 97.3], [0, 9], { left: 0, top: 0, width: 800, height: 400 }, false);
  assert.ok(ax.scale.x !== ax.scale.y);
  assert.ok(ax.stretch > 1);
});

// ── Body Plan ───────────────────────────────────────────────────
test('Body 기본: 후부(St 0~10)는 CL 왼쪽, 전부(St 10~20)는 CL 오른쪽', () => {
  const svg = renderBodyPlan(table, { symmetric: false });
  const cx = Number(svg.match(/class="cl-line" x1="([\d.]+)"/)[1]);
  const xsOf = (key) => {
    const m = svg.match(new RegExp(`data-key="${key}"[^]*?</g>`));
    return [...m[0].matchAll(/ d="M([\d.-]+),/g)].map((v) => Number(v[1]));
  };
  for (const st of [0, 5, 9]) for (const x of xsOf(st)) assert.ok(x <= cx + 0.01, `St ${st} 왼쪽 위반`);
  for (const st of [11, 15, 20]) for (const x of xsOf(st)) assert.ok(x >= cx - 0.01, `St ${st} 오른쪽 위반`);
});

test('Body 기본: 중앙 단면 St 10은 좌우 양쪽에 모두 그려지고 전체 그룹은 26개', () => {
  const svg = renderBodyPlan(table, { symmetric: false });
  assert.equal(count(svg, /class="station" data-key="10"/g), 2);
  assert.equal(count(svg, /class="station"/g), 26);
});

test('Body 기본: 반폭 눈금은 0, 2, 4, 6, 8 (좌우 같은 절댓값)', () => {
  const svg = renderBodyPlan(table, { symmetric: false });
  const ticks = [...svg.matchAll(/class="y-tick"[^>]*>([^<]*)</g)].map((m) => Math.abs(Number(m[1])));
  assert.deepEqual([...new Set(ticks)].sort((a, b) => a - b), [0, 2, 4, 6, 8]);
});

test('Body 기본: 대표 스테이션 라벨(0, 4, 12, 16, 20)만 표시해 겹침을 피한다', () => {
  assert.deepEqual(majorLabels(renderBodyPlan(table, {})), [0, 4, 12, 16, 20]);
});

test('Body: 마우스 오버 툴팁(title)에 St·X·Y·Z가 들어 있다', () => {
  const svg = renderBodyPlan(table, {});
  assert.match(svg, /<title>St 0\.5 · X=2\.43 · Y=-3\.27 · Z=6\.5<\/title>/);
});

test('Body 선택 강조: 선택한 스테이션 외의 선은 dim', () => {
  const svg = renderBodyPlan(table, { selected: '10' });
  assert.equal(count(svg, /class="station dim"/g), 24);
  assert.equal(count(svg, /class="station" data-key="10"/g), 2);
});

test('Body 대칭: 50개 그룹, 눈금 -8~8, 축 제목 문구', () => {
  const svg = renderBodyPlan(table, { symmetric: true });
  assert.equal(count(svg, /class="station"/g), 50);
  const ticks = [...svg.matchAll(/class="y-tick"[^>]*>([^<]*)</g)].map((m) => m[1]);
  assert.deepEqual(ticks, ['-8', '-6', '-4', '-2', '0', '2', '4', '6', '8']);
  assert.match(svg, /횡좌표 Y \(-Y ~ \+Y, 길이 단위\)/);
});

test('Body 대칭: 후부(St ≤10)는 점선, 전부는 실선으로 구분', () => {
  const svg = renderBodyPlan(table, { symmetric: true });
  assert.equal(count(svg, /stroke-dasharray="6 3"/g), 26); // aft 13개 × 좌우 2
});

test('Body: 1:1 실제 비율 안내 문구 (equal=true)', () => {
  assert.match(renderBodyPlan(table, { equal: true }), /1:1 실제 비율/);
});

// ── Half Breadth Plan ───────────────────────────────────────────
test('Half Breadth: 수선 7개 곡선·범례 7개', () => {
  const svg = renderHalfBreadthPlan(table, { symmetric: false, equal: false });
  assert.equal(count(svg, /class="wl-curve"/g), 7);
  assert.equal(count(svg, /class="legend-wl"/g), 7);
});

test('Half Breadth 대칭: 곡선 경로 14개, 범례는 7개 유지', () => {
  const svg = renderHalfBreadthPlan(table, { symmetric: true, equal: false });
  assert.equal(count(svg, /class="wl-path"/g), 14);
  assert.equal(count(svg, /class="legend-wl"/g), 7);
});

test('Half Breadth: 라벨은 짝수 주요 스테이션만, 0.5 간격은 미세 눈금', () => {
  const svg = renderHalfBreadthPlan(table, {});
  assert.deepEqual(majorLabels(svg), MAJOR);
  assert.equal(count(svg, /class="x-major"/g), 11);
  assert.equal(count(svg, /class="x-minor"/g), 14);
});

test('Half Breadth: 0.5 간격 위치도 마우스 오버 툴팁으로 확인된다', () => {
  assert.match(renderHalfBreadthPlan(table, {}), /<title>St 0\.5 · X=2\.43<\/title>/);
});

test('Half Breadth: 방향 안내는 플롯 바깥 상단(y=22)에 있고 곡선과 겹치지 않는다', () => {
  const svg = renderHalfBreadthPlan(table, {});
  const m = svg.match(/y="(\d+)"[^>]*>← 선미\(X=0, St 0\)/);
  assert.ok(m, '방향 안내 없음');
  assert.ok(Number(m[1]) < 64, `안내 y=${m[1]}`);
  assert.match(svg, /선수\(X=97\.3, St 20\) →/);
});

test('Half Breadth: Y축 상단 여백 — 최대 반폭 8.20보다 큰 9까지 확보', () => {
  assert.equal(Number(renderHalfBreadthPlan(table, {}).match(/data-ymax="([\d.]+)"/)[1]), 9);
});

test('Half Breadth: CL 라벨은 플롯 오른쪽 바깥에 있다', () => {
  assert.match(renderHalfBreadthPlan(table, {}), /class="cl-label"/);
});

test('Half Breadth: 세로 확대 안내(기본 1:1 꺼짐)와 1:1 전환 문구', () => {
  assert.match(renderHalfBreadthPlan(table, { equal: false }), /세로 확대 보기 \(실제 비율과 다름\)/);
  assert.match(renderHalfBreadthPlan(table, { equal: true }), /1:1 실제 비율/);
});

test('Half Breadth 선택 강조: 선택한 수선 외 곡선은 dim', () => {
  assert.equal(count(renderHalfBreadthPlan(table, { selected: '5.2' }), /class="wl-curve dim"/g), 6);
});

test('Half Breadth 스테이션 선택: 해당 X 위치에 강조 띠', () => {
  assert.equal(count(renderHalfBreadthPlan(table, { selStation: '12' }), /class="sel-band"/g), 1);
});

// ── Profile Plan ────────────────────────────────────────────────
test('Profile 기본: 버턱선 Y=1,2,4,6,7.5,8 여섯 개와 선형 보간 안내', () => {
  const svg = renderProfilePlan(table, {});
  assert.equal(count(svg, /class="buttock"/g), 6);
  assert.equal(count(svg, /class="legend-buttock"/g), 6);
  assert.match(svg, /선형 보간/);
});

test('Profile: 임의 외삽 없음 안내 문구(Z=0·7.8 경계까지 연장하지 않음)', () => {
  assert.match(renderProfilePlan(table, {}), /임의 외삽 없이/);
});

test('Profile: X축 양 끝 방향 표기(선미 St 0 / 선수 St 20)', () => {
  const svg = renderProfilePlan(table, {});
  assert.match(svg, /← 선미 \(St 0\)/);
  assert.match(svg, /선수 \(St 20\) →/);
});

test('Profile: 주요 스테이션 라벨 짝수 0~20, 58.38(St 12) 표시', () => {
  const svg = renderProfilePlan(table, {});
  assert.deepEqual(majorLabels(svg), MAJOR);
  assert.match(svg, />58\.38</);
});

test('Profile: 소수 3자리 Y(8.125)를 받아 선과 범례를 만든다', () => {
  const svg = renderProfilePlan(table, { ys: [8.125] });
  assert.match(svg, /Y = 8\.125/);
  assert.equal(count(svg, /class="buttock"/g), 1);
  assert.doesNotMatch(svg, /NaN|undefined/);
});

test('Profile: 특정 Y만 선택하면 그 개수만 그린다', () => {
  assert.equal(count(renderProfilePlan(table, { ys: [2, 8] }), /class="buttock"/g), 2);
});

test('Profile Y=2는 선수·선미 두 조각으로 나뉘고 각 조각은 선으로 이어진다', () => {
  const svg = renderProfilePlan(table, { ys: [2] });
  const paths = svg.match(/class="buttock-seg" d="([^"]+)"/g) || [];
  assert.equal(paths.length, 2, `조각 수 ${paths.length}`);
  for (const p of paths) assert.ok((p.match(/L/g) || []).length >= 1, '점 1개짜리 조각');
});

test('버턱선 Y=8.2 평행중부: 스테이션 8의 평탄 구간은 세로 선분(run 2점)', () => {
  const { runs } = buttockRuns(table, 8.2);
  const st8 = runs.find((r) => r.length === 2 && r[0].station === 8 && r[1].station === 8);
  assert.ok(st8, '스테이션 8 세로 선분 없음');
  assert.equal(st8[0].x, 38.92);
  assert.equal(st8[0].z, 3.9);
  assert.equal(st8[1].z, 7.8);
});

test('Profile Y=8.2: 평탄 구간은 점이 아니라 선으로 그린다', () => {
  const svg = renderProfilePlan(table, { ys: [8.2] });
  assert.equal(count(svg, /class="buttock-mark"/g), 0);
  assert.ok(count(svg, /class="buttock-seg"/g) >= 5);
});

test('Profile St 12 Y=8.13: 두 교차점이 모두 표시된다', () => {
  assert.ok(count(renderProfilePlan(table, { ys: [8.13] }), /class="buttock-mark"/g) >= 2);
});

test('Profile: 세로 확대 안내와 1:1 전환 문구', () => {
  assert.match(renderProfilePlan(table, { equal: false }), /세로 확대 보기 \(실제 비율과 다름\)/);
  assert.match(renderProfilePlan(table, { equal: true }), /1:1 실제 비율/);
});

test('Profile 선택 강조: 선택한 Y 외 버턱선은 dim', () => {
  assert.equal(count(renderProfilePlan(table, { selected: '4' }), /class="buttock dim"/g), 5);
});

// ── 공통 ────────────────────────────────────────────────────────
test('모든 도면 출력에 NaN/undefined/Infinity가 없다', () => {
  for (const svg of [
    renderBodyPlan(table, { symmetric: true, equal: false }),
    renderHalfBreadthPlan(table, { symmetric: true, equal: true, selStation: '0.5' }),
    renderProfilePlan(table, { ys: [1, 2, 4, 6, 7.5, 8, 8.13, 8.125], equal: true, selected: '8' }),
  ]) {
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  }
});

// ── 사람 검토에서 발견된 Body Plan 문제 (1:1 OFF 기준) ───────────
test('Body 1:1 OFF: CL 라벨과 St 20 라벨이 서로 겹치지 않는다(같은 위치 금지)', () => {
  const svg = renderBodyPlan(table, { equal: false });
  const cl = svg.match(/<text[^>]*>CL \(Y=0\)<\/text>/)[0];
  const st20 = svg.match(/<text class="st-label"[^>]*>St 20<\/text>/);
  if (st20) {
    const pos = (t) => [Number(t.match(/x="([\d.-]+)"/)[1]), Number(t.match(/y="([\d.-]+)"/)[1])];
    const [cx1, cy1] = pos(cl);
    const [cx2, cy2] = pos(st20[0]);
    assert.ok(Math.abs(cx1 - cx2) > 20 || Math.abs(cy1 - cy2) > 12, `CL(${cx1},${cy1}) 와 St 20(${cx2},${cy2}) 겹침`);
  }
});

test('Body 1:1 OFF: St 10 라벨은 Y=0(CL) 눈금이 아니라 실제 St 10의 위치에 놓인다', () => {
  const svg = renderBodyPlan(table, { equal: false });
  const m = svg.match(/<text class="st-label" x="([\d.]+)"[^>]*>St 10 = /);
  assert.ok(m, 'St 10 기준 단면 라벨 없음');
  const cx = Number(svg.match(/class="cl-line" x1="([\d.]+)"/)[1]);
  // 라벨은 CL 위가 아니라, 기준선 아래 실제 St 10 반폭 6.09에 맞춰 두거나 CL과 분리된 곳에 둬야 한다.
  assert.ok(Math.abs(Number(m[1]) - cx) > 8, `St 10 라벨이 CL 눈금 위(x=${m[1]}, cx=${cx})에 있음`);
});

test('Body 기본(비대칭): 반폭 눈금이 왼쪽에도 8, 6, 4, 2 로 대칭 표시된다', () => {
  const svg = renderBodyPlan(table, { symmetric: false, equal: false });
  const labels = [...svg.matchAll(/class="y-tick"[^>]*>([^<]*)</g)].map((m) => m[1]);
  for (const v of ['2', '4', '6', '8']) assert.ok(labels.includes(v), `눈금 ${v} 없음 (${labels})`);
  // 왼쪽 눈금은 음수 표기가 아니라 절댓값으로 같은 숫자가 나와야 한다(좌우 대칭 표시)
  assert.ok(labels.filter((l) => l === '8').length >= 2, `왼쪽 8 눈금 없음 (${labels})`);
});

test('Body 선택 강조(St 14): 선택 외 선은 dim 클래스를 달고, index.html에 .dim 스타일이 있다', () => {
  const svg = renderBodyPlan(table, { selected: '14' });
  // 스테이션 14는 한 그룹(St 14)뿐이므로, 흐려진 그룹 수 = 전체 그룹 수 − 1
  const total = count(svg, /<g class="station[ "]/g);
  assert.equal(count(svg, /<g class="station dim"/g), total - 1);
  assert.equal(count(svg, /<g class="station"[^>]*data-key="14"/g), 1);
  const html = require('node:fs').readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /\.station\.dim[^{]*\{[^}]*opacity/);
});

test('Body 1:1 OFF: 점선 CL 기둥이 어떤 스테이션 라벨(St 20 등) 글자 위를 지나지 않는다', () => {
  const svg = renderBodyPlan(table, { equal: false });
  const cx = Number(svg.match(/class="cl-line" x1="([\d.]+)"/)[1]);
  const labels = [...svg.matchAll(/<text class="st-label" x="([\d.-]+)"[^>]*text-anchor="(\w+)"[^>]*>(St [\d.]+)</g)];
  assert.ok(labels.length >= 4, `라벨 수 ${labels.length}`);
  for (const [, xs, anchor, name] of labels) {
    const x = Number(xs);
    // 라벨 글자 폭은 대략 6px/글자. 시작·끝 쪽 기준으로 CL 기둥(cx)과 최소 4px 떨어져야 한다.
    const width = name.length * 6;
    const left = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x;
    const right = anchor === 'start' ? x + width : anchor === 'middle' ? x + width / 2 : x;
    assert.ok(!(left - 4 <= cx && cx <= right + 4), `${name} 라벨(${left.toFixed(1)}~${right.toFixed(1)})이 CL(x=${cx}) 위에 있음`);
  }
});

// ── 2026-12-18 추가 요구: 방향 표기 통일, 다중 교차 설명, 버턱선 범례 클릭 ──
test('방향 표기 통일: Body 후부/전부는 선미/선수로 표기', () => {
  const svg = renderBodyPlan(table, { symmetric: false });
  assert.match(svg, /← 선미 \(St 0~10\)/);
  assert.match(svg, /선수 \(St 10~20\) →/);
  assert.doesNotMatch(svg, /후부 \(St 0~10\)/);
});

test('방향 표기 통일: Profile 양 끝은 ← 선미 (St 0) / 선수 (St 20) →', () => {
  const svg = renderProfilePlan(table, {});
  assert.match(svg, /← 선미 \(St 0\)/);
  assert.match(svg, /선수 \(St 20\) →/);
  assert.doesNotMatch(svg, /후부 \(St 0\)/);
});

test('Profile 범례: 다중 교차 스테이션이 점으로만 표시된다는 설명이 있다', () => {
  const svg = renderProfilePlan(table, { ys: [8.125] });
  assert.match(svg, /다중 교차 스테이션은/);
  assert.match(svg, /오연결 방지로 점만 표시/);
});

test('Profile 버턱선 범례 클릭 강조: 선택 외 버턱선은 dim, 범례 항목은 data-y를 가진다', () => {
  const svg = renderProfilePlan(table, { ys: [1, 2, 4], selected: '2' });
  assert.equal(count(svg, /<g class="buttock dim"/g), 2);
  assert.match(svg, /<g class="legend-buttock" data-y="1"/);
  assert.match(svg, /<g class="legend-buttock" data-y="2"/);
});

test('빈 상태: 도면 대신 안내 문구를 주는 함수가 있다', () => {
  const { renderEmptyNotice } = require('../src/renderer.js');
  assert.equal(typeof renderEmptyNotice, 'function');
  assert.match(renderEmptyNotice(), /오프셋 파일\(\.txt \/ \.csv\)을 선택하거나 끌어다 놓으면 3개 선도가 표시됩니다\./);
});

test('빈 상태 안내 문구는 SVG 파일 저장 가능 여부와 상관없이 텍스트만 가진다', () => {
  const { renderEmptyNotice } = require('../src/renderer.js');
  assert.doesNotMatch(renderEmptyNotice(), /<svg/);
});

test('원본 표 패널: 스테이션×수선 표를 만들고 빈 상태는 안내 문구를 준다', () => {
  const { renderDataTable } = require('../src/renderer.js');
  const html = renderDataTable(table);
  assert.match(html, /<table/);
  assert.equal(count(html, /<tr>/g), 1 + table.stations.length);
  assert.match(html, /<th>Z=6\.5<\/th>/);
  assert.equal(renderDataTable(null), '표시할 데이터가 없습니다.');
});

test('Profile 범례 설명 줄은 SVG 오른쪽 밖으로 나가지 않도록 두 줄 이하로 나뉜다', () => {
  const svg = renderProfilePlan(table, { ys: [1, 2, 4, 6, 7.5, 8] });
  const lines = [...svg.matchAll(/<text x="(\d+)"[^>]*>([^<]*)<\/text>/g)]
    .filter(([, , t]) => /다중 교차|오연결/.test(t));
  assert.ok(lines.length >= 1, '다중 교차 설명 없음');
  for (const [, x, t] of lines) assert.ok(Number(x) + t.length * 6 <= 900, `설명이 SVG 폭을 넘음: ${t}`);
});

test('Half Breadth: CL 라벨은 St 20 라벨과 같은 높이에 놓이지 않는다', () => {
  const svg = renderHalfBreadthPlan(table, {});
  const cl = svg.match(/<text class="cl-label" x="([\d.]+)" y="([\d.]+)"/);
  const st20 = svg.match(/<text class="st-label" x="([\d.]+)" y="([\d.]+)"[^>]*>St 20</);
  assert.ok(cl && st20, 'CL/St 20 라벨 없음');
  const dx = Math.abs(Number(cl[1]) - Number(st20[1]));
  const dy = Math.abs(Number(cl[2]) - Number(st20[2]));
  assert.ok(dx > 30 || dy > 14, `CL(${cl[1]},${cl[2]})과 St 20(${st20[1]},${st20[2]}) 겹침 위험`);
});

test('Profile 1:1 ON: Z 축 라벨은 서로 겹치지 않도록 간격을 줄인다(인접 라벨 간격 ≥ 12px)', () => {
  const svg = renderProfilePlan(table, { equal: true });
  const ys = [...svg.matchAll(/<text x="[\d.]+" y="([\d.]+)"[^>]*>Z [\d.]+<\/text>/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= 12, `Z 라벨 간격 ${ys[i] - ys[i - 1]}px`);
});
