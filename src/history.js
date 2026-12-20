'use strict';

/**
 * 이전 상태 스택 (UI와 분리된 순수 로직, 브라우저 history API 사용 안 함).
 * 상태 항목: { kind: '내장' | '업로드' | '빈 상태', label: string, table: object | null }
 * - 파싱에 실패한 파일은 호출자가 push하지 않는다(화면 유지 규칙).
 * - 최대 maxSize 단계까지만 보관하고 가장 오래된 항목부터 버린다.
 */
function createHistory(maxSize = 20) {
  const stack = [];
  let current = null;

  return {
    /** 현재 상태를 설정한다. 이전 current는 스택에 쌓는다(동일 상태 연속 저장은 건너뜀). */
    set(next) {
      if (current !== null) {
        const same = current.kind === next.kind && current.label === next.label;
        if (!same) {
          stack.push(current);
          if (stack.length > maxSize) stack.shift();
        }
      }
      current = next;
    },
    /** 직전 상태로 되돌린다. 되돌릴 상태가 없으면 null. */
    back() {
      if (stack.length === 0) return null;
      current = stack.pop();
      return current;
    },
    current() { return current; },
    canBack() { return stack.length > 0; },
    size() { return stack.length; },
  };
}

const historyApi = { createHistory };
if (typeof module !== 'undefined' && module.exports) module.exports = historyApi;
if (typeof globalThis !== 'undefined') Object.assign(globalThis, historyApi);
