/* 앱 본체: 파일 입력 → 파싱 → 3면도 렌더 → 선택/툴팁/토글.
 * 계산은 geometry.js, 그리기는 renderer.js, 파싱은 parser.js에 있다. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const state = { table: null, ys: [1, 2, 4, 6, 7.5, 8], selected: { body: null, hb: null, profile: null } };

  function showError(msg) {
    const el = $('err');
    el.textContent = msg;
    el.classList.add('show');
  }
  function clearError() { $('err').classList.remove('show'); }

  function loadText(text, label) {
    try {
      const table = parseOffsetTable(text);
      state.table = table;
      clearError();
      $('srcLabel').textContent = `데이터: ${label} (스테이션 ${table.stations.length}개, 수선 ${table.waterlines.length}개)`;
      render();
    } catch (e) {
      showError(e.message || '파일을 읽을 수 없습니다.');
    }
  }

  function loadDefault() { loadText(SAMPLE_OFFSET_TEXT, '기본 offset-table.txt (내장)'); }

  function readFile(file) {
    if (!file) return;
    if (!/\.(txt|csv)$/i.test(file.name)) {
      showError('.txt 또는 .csv 파일만 올릴 수 있습니다.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => loadText(String(reader.result), file.name);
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
    chipRow($('bodyChips'), t.stations.map((s) => ({ label: `St ${s.station}`, value: s.station })),
      state.selected.body, (v) => { state.selected.body = v; render(); });
    chipRow($('hbChips'), t.waterlines.map((z) => ({ label: `Z ${z}`, value: z })),
      state.selected.hb, (v) => { state.selected.hb = v; render(); });
  }

  function render() {
    const t = state.table;
    if (!t) return;
    const equal = $('equal').checked;
    const sym = $('sym').checked;
    renderChips();
    $('body').innerHTML = renderBodyPlan(t, { symmetric: sym, equal, selected: state.selected.body });
    $('hb').innerHTML = renderHalfBreadthPlan(t, { symmetric: sym, equal, selected: state.selected.hb });
    $('profile').innerHTML = renderProfilePlan(t, { ys: state.ys, equal });
    attachInteractions();
  }

  // 선/점을 클릭하면 그 스테이션(Body) 또는 수선(HB)을 선택해 나머지를 흐리게 한다.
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
    document.querySelectorAll('#profile g.buttock').forEach((g) => {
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
  $('equal').addEventListener('change', render);
  $('sym').addEventListener('change', render);
  $('ysApply').addEventListener('click', applyYs);
  $('ysInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') applyYs(); });

  loadDefault();
})();
