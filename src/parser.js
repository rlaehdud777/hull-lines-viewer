'use strict';

/**
 * offset-table.txt(CSV) 파서.
 * - '#'으로 시작하는 줄과 빈 줄은 무시한다.
 * - 첫 번째 데이터 줄은 머리글: station,position,<Z 값들...>
 * - 본문 셀은 해당 (X, Z)에서의 반폭 Y.
 * 잘못된 입력은 크래시 대신 한국어 오류를 던진다.
 */

function parseOffsetTable(text) {
  if (typeof text !== 'string') {
    throw new Error('입력 데이터가 문자열이 아닙니다.');
  }

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  if (lines.length === 0) {
    throw new Error('데이터가 없습니다. 파일이 비어 있거나 주석만 있습니다.');
  }

  const header = lines[0].split(',').map((c) => c.trim());
  if (header.length < 3) {
    throw new Error('머리글 열 개수가 부족합니다. (station, position, 수선 높이 최소 1개 필요)');
  }

  const waterlines = header.slice(2).map((c) => toNumber(c, '수선 높이(머리글)'));
  const expectedCols = header.length;
  const stations = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(',').map((c) => c.trim());
    const rowNo = i + 1; // 머리글 다음 줄부터 사람이 읽는 줄 번호 기준
    if (cells.length !== expectedCols) {
      throw new Error(
        `${rowNo}번째 줄의 열 개수가 맞지 않습니다. (머리글 ${expectedCols}개, 이 줄 ${cells.length}개)`,
      );
    }
    const station = toNumber(cells[0], `${rowNo}번째 줄의 station`);
    const position = toNumber(cells[1], `${rowNo}번째 줄의 position(X)`);
    const halfBreadths = cells
      .slice(2)
      .map((c, k) => toNumber(c, `${rowNo}번째 줄의 Z=${waterlines[k]} 반폭`));
    stations.push({ station, position, halfBreadths });
  }

  return { waterlines, stations };
}

function toNumber(raw, where) {
  if (raw === '' || raw === undefined) {
    throw new Error(`${where}에 숫자가 없습니다(빈 칸).`);
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    throw new Error(`${where}의 값 "${raw}"은(는) 숫자가 아닙니다.`);
  }
  return n;
}



if (typeof module !== "undefined" && module.exports) module.exports = { parseOffsetTable };
if (typeof globalThis !== "undefined") Object.assign(globalThis, { parseOffsetTable });
