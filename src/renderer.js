'use strict';

/**
 * SVG 도면 렌더러 (순수 함수: 데이터 → SVG 문자열).
 * 계산은 geometry.js에 맡기고, 여기서는 그리기만 한다.
 * 모든 좌표 단위는 원본과 같은 "미지의 길이 단위"이며 표기에 단위를 붙이지 않는다.
 */

const { buttockLine, buttockRuns } = require('./geometry.js');

const DEFAULT_BUTTOCKS = [1, 2, 4, 6, 7.5, 8];
const PALETTE = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2'];
const BUTTOCK_PALETTE = ['#17becf', '#bcbd22', '#7f7f7f', '#e6550d', '#3182bd', '#31a354', '#756bb1', '#636363'];

function fitAxes(xRange, yRange, box, equal) {
  const [x0, x1] = xRange;
  const [y0, y1] = yRange;
  const spanX = x1 - x0 || 1;
  const spanY = y1 - y0 || 1;
  let sx = box.width / spanX;
  let sy = box.height / spanY;
  if (equal) {
    const s = Math.min(sx, sy);
    sx = s;
    sy = s;
  }
  return {
    scale: { x: sx, y: sy },
    toX: (v) => box.left + (v - x0) * sx,
    toY: (v) => box.top + box.height - (v - y0) * sy,
  };
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function polyline(points, cls, color) {
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');
  return `<path class="${cls}" d="${d}" fill="none" stroke="${color}" stroke-width="2"/>`;
}

function svgWrap(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px;height:auto" font-family="sans-serif" font-size="12">${body}</svg>`;
}

// 스테이션 눈금: 'St n' 라벨은 모두 표시하되 두 줄 겹침을 피하려고 위치 값은 간격이 넓은 스테이션에만 표시한다.
function stationLabels(table, ax, box) {
  // 두 줄 라벨을 모두 90° 회전해 가로 겹침을 없앤다.
  // 1줄: St 번호, 2줄: X(position) 값 (스펙: 실제 스테이션 위치 눈금 표시)
  const sorted = [...table.stations].sort((a, b) => a.position - b.position);
  const yBase = box.top + box.height + 16;
  let out = '';
  for (const s of sorted) {
    const x = ax.toX(s.position).toFixed(2);
    out += `<text x="${x}" y="${yBase}" transform="rotate(-90 ${x} ${yBase})" text-anchor="start" dominant-baseline="middle" fill="#555" font-size="10">St ${esc(s.station)}</text>`;
    out += `<text class="pos-label" x="${+x + 10}" y="${yBase}" transform="rotate(-90 ${+x + 10} ${yBase})" text-anchor="start" dominant-baseline="middle" fill="#999" font-size="9">${esc(s.position)}</text>`;
  }
  return out;
}

// Y축 눈금 (반폭). 0과 최대값을 포함한 간단한 정수/0.5 단위 눈금.
function yTicks(ax, box, yMin, yMax, step) {
  let out = '';
  for (let v = Math.ceil(yMin / step) * step; v <= yMax + 1e-9; v += step) {
    const y = ax.toY(v).toFixed(2);
    out += `<line x1="${box.left - 4}" x2="${box.left}" y1="${y}" y2="${y}" stroke="#666"/>`;
    out += `<text x="${box.left - 6}" y="${y}" text-anchor="end" dominant-baseline="middle" fill="#666" font-size="10">${+v.toFixed(2)}</text>`;
  }
  return out;
}

// ── Body Plan (Y–Z): 스테이션별 횡단면 ─────────────────────────
// 기본: 후부(St <= 10)는 CL 왼쪽, 전부(St > 10)는 CL 오른쪽 (조선 도면 관례).
// 대칭: 모든 스테이션을 CL 양쪽에 그린다.
function renderBodyPlan(table, { symmetric = false } = {}) {
  const W = 760, H = 460;
  const box = { left: 60, top: 30, width: W - 100, height: H - 90 };
  const ys = table.stations.flatMap((s) => s.halfBreadths);
  const yMax = Math.max(...ys);
  // 기본 모드도 좌우를 쓰므로 축은 항상 -Y ~ +Y
  const ax = fitAxes([-yMax, yMax], [0, Math.max(...table.waterlines)], box, true);
  const cx = ax.toX(0);
  let body = '';

  // 수선(WL) 보조선 + Z 라벨
  for (const z of table.waterlines) {
    const y = ax.toY(z).toFixed(2);
    body += `<line class="wl-line" x1="${box.left}" x2="${box.left + box.width}" y1="${y}" y2="${y}" stroke="#ddd"/>`;
    body += `<text x="${box.left - 6}" y="${y}" text-anchor="end" dominant-baseline="middle" fill="#666">Z ${z}</text>`;
  }
  // 중심선(CL)
  body += `<line class="cl-line" x1="${cx.toFixed(2)}" x2="${cx.toFixed(2)}" y1="${box.top}" y2="${box.top + box.height}" stroke="#999" stroke-dasharray="4 3"/>`;
  body += `<text x="${cx.toFixed(2)}" y="${box.top - 8}" text-anchor="middle" fill="#333">CL (Y=0)</text>`;

  const sideOf = (st) => (symmetric ? 'both' : st.station <= 10 ? 'left' : 'right');
  table.stations.forEach((s, idx) => {
    const color = PALETTE[idx % PALETTE.length];
    const side = sideOf(s);
    const sign = [];
    if (side === 'right' || side === 'both') sign.push(1);
    if (side === 'left' || side === 'both') sign.push(-1);
    for (const sg of sign) {
      const pts = [[cx, ax.toY(0)], ...table.waterlines.map((z, k) => [ax.toX(sg * s.halfBreadths[k]), ax.toY(z)])];
      body += `<g class="station" data-station="${esc(s.station)}">${polyline(pts, 'station-path', color)}</g>`;
    }
  });

  // 방향 라벨 (기본 모드: 박스 위쪽 바깥, 곡선과 겹치지 않음)
  if (!symmetric) {
    body += `<text x="${box.left + 4}" y="14" fill="#333">← 후부 (St 0~10)</text>`;
    body += `<text x="${box.left + box.width - 4}" y="14" text-anchor="end" fill="#333">전부 (St 10~20) →</text>`;
  }
  body += `<text x="${box.left + box.width / 2}" y="${H - 6}" text-anchor="middle" fill="#333">반폭 Y (길이 단위)</text>`;
  body += `<text x="14" y="${box.top + box.height / 2}" transform="rotate(-90 14 ${box.top + box.height / 2})" text-anchor="middle" fill="#333">수선 높이 Z</text>`;
  return svgWrap(W, H, body);
}

// ── Half Breadth Plan (X–Y): 수선별 곡선 ───────────────────────
function renderHalfBreadthPlan(table, { symmetric = false, equal = false } = {}) {
  const W = 860, H = 460;
  const box = { left: 60, top: 30, width: W - 230, height: H - 90 };
  const xs = table.stations.map((s) => s.position);
  const ys = table.stations.flatMap((s) => s.halfBreadths);
  const yMax = Math.max(...ys);
  const yMin = symmetric ? -yMax : 0;
  const ax = fitAxes([Math.min(...xs), Math.max(...xs)], [yMin, yMax], box, equal);
  let body = '';

  // X 방향 스테이션 눈금
  for (const s of table.stations) {
    const x = ax.toX(s.position).toFixed(2);
    body += `<line x1="${x}" x2="${x}" y1="${box.top}" y2="${box.top + box.height}" stroke="#f0f0f0"/>`;
  }
  body += stationLabels(table, ax, box);
  // CL (Y=0)
  const y0 = ax.toY(0).toFixed(2);
  body += `<line class="cl-line" x1="${box.left}" x2="${box.left + box.width}" y1="${y0}" y2="${y0}" stroke="#999" stroke-dasharray="4 3"/>`;
  body += `<text x="${box.left + box.width + 4}" y="${y0}" dominant-baseline="middle" fill="#333">CL</text>`;

  const legend = [];
  table.waterlines.forEach((z, k) => {
    const color = PALETTE[k % PALETTE.length];
    const pts = table.stations.map((s) => [ax.toX(s.position), ax.toY(s.halfBreadths[k])]);
    body += `<g class="wl-curve" data-wl="${z}">${polyline(pts, 'wl-path', color)}</g>`;
    if (symmetric) {
      const mirror = table.stations.map((s) => [ax.toX(s.position), ax.toY(-s.halfBreadths[k])]);
      body += `<g class="wl-curve" data-wl="${z}">${polyline(mirror, 'wl-path', color)}</g>`;
    }
    legend.push({ z, color });
  });

  // 범례 (수선 7개) — viewBox 오른쪽 안쪽에 들어가도록 폭을 계산
  const lx = box.left + box.width + 40;
  body += `<text x="${lx}" y="${box.top + 10}" font-weight="bold" fill="#333">수선 (WL)</text>`;
  legend.forEach((l, i) => {
    const y = box.top + 30 + i * 20;
    body += `<g class="legend-wl"><rect x="${lx}" y="${y - 8}" width="14" height="10" fill="${l.color}"/><text x="${lx + 20}" y="${y}" fill="#333">Z = ${l.z}</text></g>`;
  });
  body += yTicks(ax, box, yMin, yMax, yMax > 5 ? 2 : 1);
  body += `<text x="${box.left + box.width / 2}" y="${H - 6}" text-anchor="middle" fill="#333">X (position, 길이 단위)</text>`;
  body += `<text x="14" y="${box.top + box.height / 2}" transform="rotate(-90 14 ${box.top + box.height / 2})" text-anchor="middle" fill="#333">반폭 Y (길이 단위)</text>`;
  if (!symmetric) body += `<text x="${box.left + 4}" y="${box.top + 14}" fill="#666" font-size="11">선미(X=0, St 0) → 선수(X=97.3, St 20), 기준 CL(Y=0)</text>`;
  return svgWrap(W, H, body);
}

// ── Profile Plan (X–Z): 버턱선 ─────────────────────────────────
function renderProfilePlan(table, { ys = DEFAULT_BUTTOCKS } = {}) {
  const W = 860, H = 460;
  const box = { left: 60, top: 30, width: W - 230, height: H - 90 };
  const xs = table.stations.map((s) => s.position);
  const zMax = Math.max(...table.waterlines);
  const ax = fitAxes([Math.min(...xs), Math.max(...xs)], [0, zMax], box, false);
  let body = '';

  // 수선 높이 Z 기준선
  for (const z of table.waterlines) {
    const y = ax.toY(z).toFixed(2);
    body += `<line class="wl-line" x1="${box.left}" x2="${box.left + box.width}" y1="${y}" y2="${y}" stroke="#eee"/>`;
    body += `<text x="${box.left - 6}" y="${y}" text-anchor="end" dominant-baseline="middle" fill="#666">Z ${z}</text>`;
  }
  // 스테이션 X 눈금
  for (const s of table.stations) {
    const x = ax.toX(s.position).toFixed(2);
    body += `<line x1="${x}" x2="${x}" y1="${box.top}" y2="${box.top + box.height}" stroke="#f3f3f3"/>`;
  }
  body += stationLabels(table, ax, box);

  const legend = [];
  ys.forEach((y, k) => {
    const color = BUTTOCK_PALETTE[k % BUTTOCK_PALETTE.length];
    const { runs, marks } = buttockRuns(table, y);
    let segs = '';
    for (const run of runs) {
      segs += polyline(run.map((p) => [ax.toX(p.x), ax.toY(p.z)]), 'buttock-seg', color);
    }
    for (const m of marks) {
      segs += `<circle class="buttock-mark" cx="${ax.toX(m.x).toFixed(2)}" cy="${ax.toY(m.z).toFixed(2)}" r="3" fill="${color}"/>`;
    }
    body += `<g class="buttock" data-y="${y}">${segs}</g>`;

    legend.push({ y, color });
  });

  const lx = box.left + box.width + 40;
  body += `<text x="${lx}" y="${box.top + 10}" font-weight="bold" fill="#333">버턱선 (Y)</text>`;
  legend.forEach((l, i) => {
    const yy = box.top + 30 + i * 20;
    body += `<g class="legend-buttock"><rect x="${lx}" y="${yy - 8}" width="14" height="10" fill="${l.color}"/><text x="${lx + 20}" y="${yy}" fill="#333">Y = ${l.y}</text></g>`;
  });
  body += `<text x="${lx}" y="${box.top + 30 + legend.length * 20 + 16}" fill="#666" font-size="11">계산: 인접 수선 사이</text>`;
  body += `<text x="${lx}" y="${box.top + 30 + legend.length * 20 + 30}" fill="#666" font-size="11">선형 보간 (직선 기준)</text>`;
  body += `<text x="${box.left + box.width / 2}" y="${H - 6}" text-anchor="middle" fill="#333">X (position, 길이 단위)</text>`;
  body += `<text x="14" y="${box.top + box.height / 2}" transform="rotate(-90 14 ${box.top + box.height / 2})" text-anchor="middle" fill="#333">수선 높이 Z</text>`;
  return svgWrap(W, H, body);
}

module.exports = { renderBodyPlan, renderHalfBreadthPlan, renderProfilePlan, fitAxes };
