/* 앱 본체: 파일 입력 → 파싱 → 3면도 렌더 → 선택/툴팁/토글 → 비우기·되돌리기·표·SVG 저장.
 * 계산은 geometry.js, 그리기는 renderer.js, 파싱은 parser.js, 이전 상태 스택은 history.js에 있다. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const hist = createHistory(20);
  const state = {
    table: null,
    ys: [1, 2, 4, 6, 7.5, 8],
    selected: { body: null, hb: null, profile: null },
    source: { kind: '빈 상태', label: '데이터: 불러온 파일 없음' },
  };

  function showError(msg) {
    const el = $('err');
    el.textContent = msg;
    el.classList.add('show');
  }
  function clearError() { $('err').classList.remove('show'); }

  function updateBackButton() { $('backBtn').disabled = !hist.canBack(); }

  function refreshLabel() {
    const t = state.table;
    if (!t) { $('srcLabel').textContent = '데이터: 불러온 파일 없음'; return; }
    $('srcLabel').textContent = `데이터: ${state.source.label} (${state.source.kind} · 스테이션 ${t.stations.length}개, 수선 ${t.waterlines.length}개)`;
  }

  // 상태를 바꾸는 유일한 경로. 성공한 변경만 히스토리에 쌓는다.
  function commit(table, kind, label) {
    hist.set({ kind, label, table });
    state.table = table;
    state.source = { kind, label };
    clearError();
    refreshLabel();
    render();
    updateBackButton();
  }

  // 파싱 실패한 파일은 상태를 바꾸지 않는다(기존 화면 유지, 히스토리에도 쌓지 않음).
  function loadText(text, kind, label) {
    let table;
    try {
      table = parseOffsetTable(text);
    } catch (e) {
      showError(e.message || '파일을 읽을 수 없습니다.');
      return false;
    }
    commit(table, kind, label);
    return true;
  }

  function loadDefault() { loadText(SAMPLE_OFFSET_TEXT, '내장', 'offset-table.txt (내장)'); }

  function clearData() {
    hist.set({ kind: '빈 상태', label: '데이터: 불러온 파일 없음', table: null });
    state.table = null;
    state.source = { kind: '빈 상태', label: '데이터: 불러온 파일 없음' };
    $('file').value = ''; // 같은 파일을 다시 올려도 change 이벤트가 나도록 초기화
    clearError();
    refreshLabel();
    render();
    updateBackButton();
  }

  function goBack() {
    const prev = hist.back();
    if (!prev) return;
    state.table = prev.table;
    state.source = { kind: prev.kind, label: prev.label };
    $('file').value = '';
    clearError();
    refreshLabel();
    render();
    updateBackButton();
  }

  function readFile(file) {
    if (!file) return;
    if (!/\.(txt|csv)$/i.test(file.name)) {
      showError('.txt 또는 .csv 파일만 올릴 수 있습니다.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => loadText(String(reader.result), '업로드', file.name);
    reader.onerror = () => showError('파일을 읽는 중 오류가 났습니다.');
    reader.readAsText(file, 'utf-8');
  }

  function chipRow(container, items, active, onPick) {
    container.innerHTML = '';
    for (const it of items) {
      const b = document.createElement('span');
      b.className = 'chip' + (String(it.value) === String(active) ? ' on' : '');
      b.textContent = it.label;
      b.addEventListener('click', () => onPick(String(active) === String(it.value) ? null : it.value));
      container.appendChild(b);
    }
  }

  function renderChips() {
    const t = state.table;
    if (!t) { $('bodyChips').innerHTML = ''; $('hbChips').innerHTML = ''; return; }
    chipRow($('bodyChips'), t.stations.map((s) => ({ label: `St ${s.station}`, value: s.station })),
      state.selected.body, (v) => { state.selected.body = v; render(); });
    chipRow($('hbChips'), t.waterlines.map((z) => ({ label: `Z ${z}`, value: z })),
      state.selected.hb, (v) => { state.selected.hb = v; render(); });
  }

  function setSaveEnabled(on) {
    document.querySelectorAll('button[data-save]').forEach((b) => { b.disabled = !on; });
  }

  function render() {
    const t = state.table;
    renderChips();
    if (!t) {
      const notice = `<div class="empty-card">${renderEmptyNotice()}</div>`;
      $('body').innerHTML = notice;
      $('hb').innerHTML = notice;
      $('profile').innerHTML = notice;
      $('dataTable').innerHTML = renderDataTable(null);
      setSaveEnabled(false);
      return;
    }
    const equal = $('equal').checked;
    const sym = $('sym').checked;
    $('body').innerHTML = renderBodyPlan(t, { symmetric: sym, equal, selected: state.selected.body });
    $('hb').innerHTML = renderHalfBreadthPlan(t, { symmetric: sym, equal, selected: state.selected.hb });
    $('profile').innerHTML = renderProfilePlan(t, { ys: state.ys, equal, selected: state.selected.profile });
    $('dataTable').innerHTML = renderDataTable(t);
    setSaveEnabled(true);
    attachInteractions();
  }

  // 선/점을 클릭하면 그 스테이션(Body), 수선(HB), 버턱선(Profile)을 선택해 나머지를 흐리게 한다.
  function attachInteractions() {
    document.querySelectorAll('#body g.station').forEach((g) => {
      g.style.cursor = 'pointer';
      g.addEventListener('click', () => {
        const k = g.getAttribute('data-key');
        state.selected.body = String(state.selected.body) === k ? null : k;
        render();
      });
    });
    document.querySelectorAll('#hb g.wl-curve').forEach((g) => {
      g.style.cursor = 'pointer';
      g.addEventListener('click', () => {
        const k = g.getAttribute('data-wl');
        state.selected.hb = String(state.selected.hb) === k ? null : k;
        render();
      });
    });
    // 버턱선: 선 자체 또는 우측 범례의 Y 항목을 클릭하면 같은 Y만 강조
    document.querySelectorAll('#profile g.buttock, #profile g.legend-buttock').forEach((g) => {
      g.style.cursor = 'pointer';
      g.addEventListener('click', () => {
        const k = g.getAttribute('data-y');
        state.selected.profile = String(state.selected.profile) === k ? null : k;
        render();
      });
    });
    // 툴팁: <title>을 화면 밖 말풍선으로 옮겨 보여 준다 (브라우저 기본 툴팁보다 빨리 뜸)
    const tip = $('tip');
    document.querySelectorAll('svg title').forEach((t) => {
      const host = t.parentNode;
      if (!host || !host.addEventListener) return;
      host.addEventListener('mousemove', (e) => {
        tip.textContent = t.textContent;
        tip.style.display = 'block';
        tip.style.left = e.clientX + 12 + 'px';
        tip.style.top = e.clientY + 12 + 'px';
      });
      host.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    });
  }

  // SVG 저장: 현재 화면의 <svg>를 그대로 .svg 파일로 내려받는다. 외부 라이브러리 없음.
  function saveSvg(key) {
    if (!state.table) return;
    const host = $(key);
    const svg = host && host.querySelector('svg');
    if (!svg) return;
    const text = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg);
    const blob = new Blob([text], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${key}-plan.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function applyYs() {
    const raw = $('ysInput').value;
    try {
      const max = state.table ? Math.max(...state.table.stations.flatMap((s) => s.halfBreadths)) : 8.2;
      state.ys = parseBreadthList(raw, max);
      $('ysMsg').textContent = '';
      render();
    } catch (e) {
      $('ysMsg').textContent = e.message;
    }
  }

  // 이벤트 연결
  $('file').addEventListener('change', (e) => readFile(e.target.files[0]));
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => readFile(e.dataTransfer.files[0]));
  $('resetBtn').addEventListener('click', loadDefault);
  $('clearBtn').addEventListener('click', clearData);
  $('backBtn').addEventListener('click', goBack);
  $('equal').addEventListener('change', render);
  $('sym').addEventListener('change', render);
  $('ysApply').addEventListener('click', applyYs);
  $('ysInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') applyYs(); });
  document.querySelectorAll('button[data-save]').forEach((b) => {
    b.addEventListener('click', () => saveSvg(b.getAttribute('data-save')));
  });

  loadDefault();
})();
