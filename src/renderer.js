'use strict';

/**
 * SVG 도면 렌더러 (순수 함수: 데이터 → SVG 문자열).
 * 계산은 geometry.js, 그리기는 이 파일. 좌표 단위는 원본과 같은 "미지의 길이 단위"이며 단위 기호는 붙이지 않는다.
 * 브라우저(<script>)와 Node 테스트 양쪽에서 로드되도록 전역/CommonJS 둘 다 내보낸다.
 */

const DEFAULT_BUTTOCKS = [1, 2, 4, 6, 7.5, 8];
const PALETTE = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2'];
const BUTTOCK_PALETTE = ['#17becf', '#bcbd22', '#7f7f7f', '#e6550d', '#3182bd', '#31a354', '#756bb1', '#636363'];
const Y_LIMIT = 9; // 최대 반폭 8.20 위로 여백을 둔 Y축 상한
const MAJOR_STATIONS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];

// Node에서는 require로, 브라우저에서는 geometry.js가 먼저 올린 전역(globalThis)에서 가져온다.
// 변수 이름 충돌을 피하려고 const 전역 대신 함수 안에서 참조한다.
function getButtockRuns() {
  if (typeof require === 'function') return require('./geometry.js').buttockRuns;
  return globalThis.buttockRuns;
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * 데이터 좌표 → 화면 좌표.
 * equal=true: X/Y 배율을 같게 맞추고(1:1) 박스 안에서 가운데 정렬.
 * stretch: 세로가 가로보다 몇 배로 확대됐는지(1:1이면 1).
 */
function fitAxes(xRange, yRange, box, equal) {
  const [x0, x1] = xRange;
  const [y0, y1] = yRange;
  const spanX = x1 - x0 || 1;
  const spanY = y1 - y0 || 1;
  let sx = box.width / spanX;
  let sy = box.height / spanY;
  let out = { ...box };
  if (equal) {
    const s = Math.min(sx, sy);
    sx = s;
    sy = s;
    const w = s * spanX;
    const h = s * spanY;
    out = { left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2, width: w, height: h };
  }
  return {
    scale: { x: sx, y: sy },
    stretch: sy / sx,
    box: out,
    toX: (v) => out.left + (v - x0) * sx,
    toY: (v) => out.top + out.height - (v - y0) * sy,
  };
}

function polyline(points, cls, color, extra = '') {
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');
  return `<path class="${cls}"${extra ? ` ${extra}` : ''} d="${d}" fill="none" stroke="${color}" stroke-width="2"/>`;
}

function svgWrap(w, h, body, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px;height:auto" font-family="sans-serif" font-size="12" role="img" aria-label="${esc(label)}">${body}</svg>`;
}

function ratioNote(equal, x, y) {
  const text = equal ? '1:1 실제 비율' : '세로 확대 보기 (실제 비율과 다름)';
  return `<text class="ratio-note" x="${x}" y="${y}" fill="${equal ? '#2ca02c' : '#d62728'}" font-size="11">${text}</text>`;
}

// X축(스테이션) 눈금. 짝수 주요 스테이션만 번호 표기, 나머지는 짧은 미세 눈금.
// 모든 스테이션에 투명 히트영역 + <title> 툴팁을 달아 마우스 오버로 번호·X를 확인한다.
function stationAxis(table, ax, box) {
  const yBase = box.top + box.height;
  let out = '';
  for (const s of table.stations) {
    const x = ax.toX(s.position).toFixed(2);
    const major = MAJOR_STATIONS.includes(s.station);
    out += `<line class="${major ? 'x-major' : 'x-minor'}" x1="${x}" x2="${x}" y1="${yBase}" y2="${yBase + (major ? 6 : 3)}" stroke="#666"/>`;
    out += `<rect class="hit" x="${(+x - 4).toFixed(2)}" y="${box.top}" width="8" height="${box.height}" fill="transparent"><title>St ${esc(s.station)} · X=${esc(s.position)}</title></rect>`;
    if (major) {
      out += `<text class="st-label" x="${x}" y="${yBase + 18}" text-anchor="middle" fill="#333" font-size="11">St ${esc(s.station)}</text>`;
      out += `<text x="${x}" y="${yBase + 31}" text-anchor="middle" fill="#888" font-size="9">${esc(s.position)}</text>`;
    }
  }
  return out;
}

// 값 눈금(세로축). absolute=true면 음수도 절댓값으로 표기(기본 Body Plan 좌/우 대칭 표시용).
function valueTicksVertical(ax, box, lo, hi, step, absolute) {
  let out = '';
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
    const y = ax.toY(v).toFixed(2);
    const label = absolute ? Math.abs(+v.toFixed(2)) : +v.toFixed(2);
    out += `<line class="grid-v" x1="${box.left}" x2="${box.left + box.width}" y1="${y}" y2="${y}" stroke="#f0f0f0"/>`;
    out += `<line x1="${box.left - 4}" x2="${box.left}" y1="${y}" y2="${y}" stroke="#666"/>`;
    out += `<text class="y-tick" x="${box.left - 6}" y="${y}" text-anchor="end" dominant-baseline="middle" fill="#666" font-size="10">${label}</text>`;
  }
  return out;
}

// 값 눈金(가로축, Body Plan용: 반폭 Y).
function valueTicksHorizontal(ax, box, lo, hi, step, absolute) {
  let out = '';
  const yBase = box.top + box.height;
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
    const x = ax.toX(v).toFixed(2);
    const label = absolute ? Math.abs(+v.toFixed(2)) : +v.toFixed(2);
    out += `<line class="grid-h" x1="${x}" x2="${x}" y1="${box.top}" y2="${yBase}" stroke="#f0f0f0"/>`;
    out += `<line x1="${x}" x2="${x}" y1="${yBase}" y2="${yBase + 4}" stroke="#666"/>`;
    out += `<text class="y-tick" x="${x}" y="${yBase + 16}" text-anchor="middle" fill="#666" font-size="10">${label}</text>`;
  }
  return out;
}

// ── Body Plan (Y–Z) ─────────────────────────────────────────────
// 기본: 후부(St ≤ 10) = CL 왼쪽, 전부(St ≥ 10) = CL 오른쪽, 중앙 단면 St 10은 양쪽 모두.
// 대칭: 모든 스테이션을 CL 양쪽에 그리고 후부는 점선, 전부는 실선.
function renderBodyPlan(table, { symmetric = false, equal = false, selected = null } = {}) {
  const W = 760, H = 500;
  const box = { left: 60, top: 60, width: 640, height: 360 };
  const zMax = Math.max(...table.waterlines);
  // 가로축 = 반폭 Y. 좌우 대칭 표시를 위해 항상 -Y_LIMIT ~ +Y_LIMIT 범위를 쓴다.
  const ax = fitAxes([-Y_LIMIT, Y_LIMIT], [0, zMax], box, equal);
  const b = ax.box;
  const cx = ax.toX(0);
  let body = '';

  // 가로 눈금: 기본 모드도 좌우(-8~8)를 모두 그리고 왼쪽은 절댓값으로 표기해 대칭을 보여준다.
  body += valueTicksHorizontal(ax, b, -8, 8, 2, !symmetric);
  for (const z of table.waterlines) {
    const y = ax.toY(z).toFixed(2);
    body += `<line class="wl-line" x1="${b.left}" x2="${b.left + b.width}" y1="${y}" y2="${y}" stroke="#ececec"/>`;
    body += `<text x="${b.left - 6}" y="${y}" text-anchor="end" dominant-baseline="middle" fill="#666" font-size="10">Z ${z}</text>`;
  }
  // 중심선(CL): 라벨은 플롯 위 가운데, 스테이션 번호 라벨과 떨어진 위치
  body += `<line class="cl-line" x1="${cx.toFixed(2)}" x2="${cx.toFixed(2)}" y1="${b.top}" y2="${b.top + b.height}" stroke="#555" stroke-dasharray="4 3"/>`;
  body += `<text class="cl-label" x="${cx.toFixed(2)}" y="${b.top - 34}" text-anchor="middle" fill="#333">CL (Y=0)</text>`;

  table.stations.forEach((s, idx) => {
    const color = PALETTE[idx % PALETTE.length];
    const aft = s.station <= 10;
    let sides;
    if (symmetric) sides = [1, -1];
    else if (s.station === 10) sides = [1, -1]; // 중앙 단면은 양쪽에 모두 표시
    else sides = [aft ? -1 : 1];
    const isDim = selected !== null && String(s.station) !== String(selected);
    for (const sg of sides) {
      const pts = [[cx, ax.toY(0)], ...table.waterlines.map((z, k) => [ax.toX(sg * s.halfBreadths[k]), ax.toY(z)])];
      const dash = symmetric && aft ? 'stroke-dasharray="6 3"' : '';
      const part = aft ? 'aft' : 'fwd';
      let g = `<g class="station${isDim ? ' dim' : ''}" data-key="${esc(s.station)}" data-part="${part}">`;
      g += polyline(pts, 'station-path', color, dash);
      // 점마다 hover 툴팁(St · X · Y · Z)
      table.waterlines.forEach((z, k) => {
        const yv = sg * s.halfBreadths[k];
        g += `<circle class="hit-pt" cx="${ax.toX(yv).toFixed(2)}" cy="${ax.toY(z).toFixed(2)}" r="5" fill="transparent"><title>St ${esc(s.station)} · X=${esc(s.position)} · Y=${yv} · Z=${z}</title></circle>`;
      });
      g += '</g>';
      body += g;
    }
  });

  // 주요 스테이션 번호: 상단 대표 스테이션만 표시. 반폭이 0에 가까운 선수·선미(St 20, St 0)는
  // 최외곽 점이 CL 기둥 바로 위에 찍히므로, 라벨을 CL 기둥과 분리된 바깥쪽 끝에 붙인다.
  const TOP_LABELS = { 0: -1, 4: -1, 12: 1, 16: 1, 20: 1 };
  const clX = cx;
  for (const s of table.stations) {
    if (!(s.station in TOP_LABELS)) continue;
    const sg = TOP_LABELS[s.station];
    const topZ = table.waterlines[table.waterlines.length - 1];
    const x = ax.toX(sg * s.halfBreadths[table.waterlines.length - 1]);
    const y = (ax.toY(topZ) - 6).toFixed(2);
    const near = Math.abs(x - clX) < 30; // CL 기둥에서 30px 안쪽이면 바깥 끝으로 민다
    const lx = near ? (sg < 0 ? clX - 34 : clX + 34) : x;
    const anchor = near ? (sg < 0 ? 'end' : 'start') : 'middle';
    body += `<text class="st-label" x="${lx.toFixed(2)}" y="${y}" text-anchor="${anchor}" fill="#333" font-size="10">St ${s.station}</text>`;
  }
  // 중앙 단면 St 10: 양쪽에 모두 그려지는 기준 단면이므로 CL 눈금 위가 아니라
  // 플롯 아래 가로축 눈금 줄 바로 아래 '기준 St 10'으로 표시(CL 기둥과 분리).
  body += `<text class="st-label" x="${(b.left + b.width - 4).toFixed(2)}" y="${(b.top + b.height + 46).toFixed(2)}" text-anchor="end" fill="#333" font-size="10">St 10 = 중앙 기준 단면(양쪽 표시)</text>`;

  if (!symmetric) {
    body += `<text x="${b.left + 4}" y="${b.top - 28}" fill="#333">← 선미 (St 0~10)</text>`;
    body += `<text x="${b.left + b.width - 4}" y="${b.top - 28}" text-anchor="end" fill="#333">선수 (St 10~20) →</text>`;
  }
  body += `<text x="${b.left + b.width / 2}" y="${H - 22}" text-anchor="middle" fill="#333">${symmetric ? '횡좌표 Y (-Y ~ +Y, 길이 단위)' : '반폭 Y (길이 단위)'}</text>`;
  body += `<text x="14" y="${b.top + b.height / 2}" transform="rotate(-90 14 ${b.top + b.height / 2})" text-anchor="middle" fill="#333">수선 높이 Z</text>`;
  body += ratioNote(equal, 14, H - 4);
  return svgWrap(W, H, body, 'Body Plan');
}

// ── Half Breadth Plan (X–Y) ─────────────────────────────────────
function renderHalfBreadthPlan(table, { symmetric = false, equal = false, selected = null, selStation = null } = {}) {
  const W = 900, H = 520;
  const box = { left: 70, top: 66, width: 640, height: 370 };
  const xs = table.stations.map((s) => s.position);
  const yTop = Y_LIMIT;
  const yBottom = symmetric ? -Y_LIMIT : 0;
  const ax = fitAxes([Math.min(...xs), Math.max(...xs)], [yBottom, yTop], box, equal);
  const b = ax.box;
  let body = '';

  if (selStation !== null) {
    const st = table.stations.find((s) => String(s.station) === String(selStation));
    if (st) {
      const x = ax.toX(st.position);
      body += `<rect class="sel-band" x="${(x - 6).toFixed(2)}" y="${b.top}" width="12" height="${b.height}" fill="#ffd54f" opacity="0.35"/>`;
    }
  }
  body += valueTicksVertical(ax, b, yBottom, yTop, 2, false);
  body += stationAxis(table, ax, b);

  // CL (Y=0): 비대칭 모드에서 CL은 플롯 아래 가장자리라 아래쪽 St 20 라벨과 같은 높이에 놓인다.
  // 그래서 라벨은 플롯 바로 위 오른쪽 끝(방향 안내 아래)에 둔다. 가운데 설명 문구와도 떨어져 있다.
  const y0 = ax.toY(0).toFixed(2);
  body += `<line class="cl-line" x1="${b.left}" x2="${b.left + b.width}" y1="${y0}" y2="${y0}" stroke="#555" stroke-dasharray="4 3"/>`;
  body += `<text class="cl-label" x="${b.left + b.width}" y="${b.top - 14}" text-anchor="end" fill="#333">CL (Y=0)</text>`;

  const legend = [];
  table.waterlines.forEach((z, k) => {
    const color = PALETTE[k % PALETTE.length];
    const dim = selected !== null && String(z) !== String(selected) ? ' dim' : '';
    const pts = table.stations.map((s) => [ax.toX(s.position), ax.toY(s.halfBreadths[k])]);
    body += `<g class="wl-curve${dim}" data-wl="${z}"><title>Z=${z}</title>${polyline(pts, 'wl-path', color)}</g>`;
    if (symmetric) {
      const mirror = table.stations.map((s) => [ax.toX(s.position), ax.toY(-s.halfBreadths[k])]);
      body += `<g class="wl-curve${dim}" data-wl="${z}"><title>Z=${z} (대칭)</title>${polyline(mirror, 'wl-path', color)}</g>`;
    }
    legend.push({ z, color });
  });

  const lx = b.left + b.width + 52;
  body += `<text x="${lx}" y="${b.top + 10}" font-weight="bold" fill="#333">수선 (WL)</text>`;
  legend.forEach((l, i) => {
    const y = b.top + 30 + i * 20;
    body += `<g class="legend-wl"><rect x="${lx}" y="${y - 8}" width="14" height="10" fill="${l.color}"/><text x="${lx + 20}" y="${y}" fill="#333">Z = ${l.z}</text></g>`;
  });

  // 방향 안내·CL 설명은 플롯 바깥 상단(제목 아래 여백)에 둔다
  body += `<text class="dir-note" x="${b.left}" y="34" fill="#333">← 선미(X=0, St 0)</text>`;
  body += `<text class="dir-note" x="${b.left + b.width}" y="34" text-anchor="end" fill="#333">선수(X=97.3, St 20) →</text>`;
  body += `<text x="${b.left + b.width / 2}" y="${b.top - 14}" text-anchor="middle" fill="#666" font-size="11">가운데 점선 = CL (Y=0)</text>`;
  body += `<text x="${b.left + b.width / 2}" y="${H - 22}" text-anchor="middle" fill="#333">X (position, 길이 단위)</text>`;
  body += `<text x="14" y="${b.top + b.height / 2}" transform="rotate(-90 14 ${b.top + b.height / 2})" text-anchor="middle" fill="#333">반폭 Y (길이 단위)</text>`;
  body += ratioNote(equal, 14, H - 4);
  body += `<g data-ymax="${yTop}"></g>`;
  return svgWrap(W, H, body, 'Half Breadth Plan');
}

// ── Profile Plan (X–Z, 버턱선) ──────────────────────────────────
function renderProfilePlan(table, { ys = DEFAULT_BUTTOCKS, equal = false, selected = null } = {}) {
  const W = 900, H = 520;
  const box = { left: 70, top: 66, width: 640, height: 370 };
  const xs = table.stations.map((s) => s.position);
  const zMax = Math.max(...table.waterlines);
  const ax = fitAxes([Math.min(...xs), Math.max(...xs)], [0, zMax], box, equal);
  const b = ax.box;
  let body = '';

  // Z 라벨: 1:1 모드는 플롯이 낮아 인접 라벨이 붙으므로 한 칸 건너뛰어 표시(수선 선은 모두 그림)
  table.waterlines.forEach((z, k) => {
    const y = ax.toY(z).toFixed(2);
    body += `<line class="wl-line" x1="${b.left}" x2="${b.left + b.width}" y1="${y}" y2="${y}" stroke="#ececec"/>`;
    if (!equal || k % 2 === 0 || k === table.waterlines.length - 1) {
      body += `<text x="${b.left - 6}" y="${y}" text-anchor="end" dominant-baseline="middle" fill="#666" font-size="10">Z ${z}</text>`;
    }
  });
  body += stationAxis(table, ax, b);

  ys.forEach((y, k) => {
    const color = BUTTOCK_PALETTE[k % BUTTOCK_PALETTE.length];
    const dim = selected !== null && String(y) !== String(selected) ? ' dim' : '';
    const { runs, marks } = getButtockRuns()(table, y);
    let segs = '';
    for (const run of runs) {
      segs += polyline(run.map((p) => [ax.toX(p.x), ax.toY(p.z)]), 'buttock-seg', color);
    }
    for (const m of marks) {
      segs += `<circle class="buttock-mark" cx="${ax.toX(m.x).toFixed(2)}" cy="${ax.toY(m.z).toFixed(2)}" r="3" fill="${color}"><title>버턱선 Y=${y} · St ${m.station} · Z=${m.z.toFixed(3)}</title></circle>`;
    }
    body += `<g class="buttock${dim}" data-y="${y}" data-tip="버턱선 Y=${y}">${segs}</g>`;
  });

  body += `<text class="dir-note" x="${b.left}" y="34" fill="#333">← 선미 (St 0)</text>`;
  body += `<text class="dir-note" x="${b.left + b.width}" y="34" text-anchor="end" fill="#333">선수 (St 20) →</text>`;

  const lx = b.left + b.width + 52;
  body += `<text x="${lx}" y="${b.top + 10}" font-weight="bold" fill="#333">버턱선 (Y)</text>`;
  ys.forEach((y, i) => {
    const yy = b.top + 30 + i * 20;
    const color = BUTTOCK_PALETTE[i % BUTTOCK_PALETTE.length];
    body += `<g class="legend-buttock" data-y="${y}"><rect x="${lx}" y="${yy - 8}" width="14" height="10" fill="${color}"/><text x="${lx + 20}" y="${yy}" fill="#333">Y = ${y}</text></g>`;
  });
  const noteY = b.top + 30 + ys.length * 20 + 16;
  body += `<text x="${lx}" y="${noteY}" fill="#666" font-size="11">계산: 인접 수선 사이</text>`;
  body += `<text x="${lx}" y="${noteY + 14}" fill="#666" font-size="11">선형 보간 (직선 기준)</text>`;
  body += `<text x="${lx}" y="${noteY + 30}" fill="#666" font-size="11">임의 외삽 없이</text>`;
  body += `<text x="${lx}" y="${noteY + 44}" fill="#666" font-size="11">교차점만 직선으로 연결</text>`;
  body += `<text x="${lx}" y="${noteY + 58}" fill="#666" font-size="11">다중 교차 스테이션은</text>`;
  body += `<text x="${lx}" y="${noteY + 72}" fill="#666" font-size="11">오연결 방지로 점만 표시</text>`;

  body += `<text x="${b.left + b.width / 2}" y="${H - 22}" text-anchor="middle" fill="#333">X (position, 길이 단위)</text>`;
  body += `<text x="14" y="${b.top + b.height / 2}" transform="rotate(-90 14 ${b.top + b.height / 2})" text-anchor="middle" fill="#333">수선 높이 Z</text>`;
  body += ratioNote(equal, 14, H - 4);
  return svgWrap(W, H, body, 'Profile Plan');
}

// 빈 상태(파일 비움) 안내: 도면 대신 중앙 안내 카드에 넣는 문구
function renderEmptyNotice() {
  return "오프셋 파일(.txt / .csv)을 선택하거나 끌어다 놓으면 3개 선도가 표시됩니다.";
}

// 원본 오프셋 표: 스테이션(행) × 수선(열). 데이터가 없으면 안내 문구를 돌려준다.
function renderDataTable(table) {
  if (!table) return "표시할 데이터가 없습니다.";
  const head = "<tr><th>St</th><th>X</th>" + table.waterlines.map((z) => "<th>Z=" + z + "</th>").join("") + "</tr>";
  const rows = table.stations.map((s) =>
    "<tr><td>" + esc(s.station) + "</td><td>" + esc(s.position) + "</td>" +
    s.halfBreadths.map((v) => "<td>" + esc(v) + "</td>").join("") + "</tr>").join("");
  return "<table class=\"data-table\">" + head + rows + "</table>";
}

const api = { renderBodyPlan, renderHalfBreadthPlan, renderProfilePlan, fitAxes, renderEmptyNotice, renderDataTable };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof globalThis !== 'undefined') Object.assign(globalThis, api);
