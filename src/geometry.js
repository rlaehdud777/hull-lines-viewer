'use strict';

/**
 * 버턱선(buttock line) 기하 엔진.
 * 규칙: 각 스테이션에서 인접 수선 구간 [Z_i, Z_{i+1}]을 모두 순회하며
 *       반폭 Y와 만나는 지점을 직선(선형 보간)으로 찾는다.
 * - 단조 증가를 가정하지 않는다(St 12의 8.13→8.12→8.15 같은 역전 구간 지원).
 * - 반폭이 같은 값으로 이어지는 구간(평행중부)은 양 끝 수선을 교차점으로 둔다.
 * - 수선 경계에서 같은 점이 두 번 잡히는 것은 제거한다.
 */

const EPS = 1e-9;

function crossingsOnSegment(z0, y0, z1, y1, y) {
  if (Math.abs(y0 - y) < EPS && Math.abs(y1 - y) < EPS) {
    return [z0, z1]; // 평행중부: 구간 전체가 절단선 위에 있음 → 양 끝점
  }
  if (Math.abs(y0 - y1) < EPS) return []; // 같은 반폭 구간이지만 절단선과 무관
  if ((y0 - y) * (y1 - y) <= 0) {
    return [z0 + ((y - y0) / (y1 - y0)) * (z1 - z0)];
  }
  return [];
}

/**
 * 한 스테이션의 반폭 배열에서 Y 절단선과 만나는 모든 Z 값(오름차순 아님, 파일 순서).
 */
function findCrossings(halfBreadths, waterlines, y) {
  const found = [];
  for (let i = 0; i < waterlines.length - 1; i++) {
    const zs = crossingsOnSegment(
      waterlines[i], halfBreadths[i], waterlines[i + 1], halfBreadths[i + 1], y,
    );
    for (const z of zs) {
      const last = found[found.length - 1];
      if (last === undefined || Math.abs(last - z) > EPS) found.push(z);
    }
  }
  return found;
}

/**
 * 첫 번째 교차 Z를 반환한다. 교차가 없으면 null.
 */
function interpolateZ(halfBreadths, waterlines, y) {
  const zs = findCrossings(halfBreadths, waterlines, y);
  return zs.length ? zs[0] : null;
}

/**
 * 버턱선 점 목록: [{ station, x, z }]. X는 스테이션 position 값.
 * 교차가 없는 스테이션은 건너뛴다.
 */
function buttockLine(table, y) {
  const points = [];
  for (const st of table.stations) {
    for (const z of findCrossings(st.halfBreadths, table.waterlines, y)) {
      if (!Number.isFinite(z)) continue;
      points.push({ station: st.station, x: st.position, z });
    }
  }
  return points;
}

/**
 * 버턱선을 그리기 위한 구조: 연속된 선 조각(runs)과 고립된 교차점(marks).
 * - 교차가 정확히 1개인 연속 스테이션은 X 순서대로 한 선으로 잇는다.
 * - 교차가 0개인 스테이션에서는 선이 끊긴다(선체 바깥).
 * - 한 스테이션에 교차가 2개 이상이면(예: St 12, Y=8.13) 그 점들은 선을 잇지 않고 marks로 따로 둔다.
 */
function buttockRuns(table, y) {
  const stations = [...table.stations].sort((a, b) => a.position - b.position);
  const runs = [];
  const marks = [];
  let current = [];
  const flush = () => {
    if (current.length) runs.push(current);
    current = [];
  };
  for (const st of stations) {
    const zs = findCrossings(st.halfBreadths, table.waterlines, y).filter(Number.isFinite);
    // 평탄 구간: 인접 두 수선의 반폭이 모두 정확히 y인 구간 → 그 X에서 세로 선분
    const flat = [];
    for (let i = 0; i < table.waterlines.length - 1; i++) {
      if (Math.abs(st.halfBreadths[i] - y) < EPS && Math.abs(st.halfBreadths[i + 1] - y) < EPS) {
        flat.push([table.waterlines[i], table.waterlines[i + 1]]);
      }
    }
    if (flat.length) {
      flush();
      const zMin = Math.min(...flat.flat());
      const zMax = Math.max(...flat.flat());
      runs.push([{ station: st.station, x: st.position, z: zMin }, { station: st.station, x: st.position, z: zMax }]);
    } else if (zs.length === 1) {
      current.push({ station: st.station, x: st.position, z: zs[0] });
    } else {
      flush();
      for (const z of zs) marks.push({ station: st.station, x: st.position, z });
    }
  }
  flush();
  return { runs, marks };
}

module.exports = { findCrossings, interpolateZ, buttockLine, buttockRuns };

