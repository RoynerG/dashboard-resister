const TOKEN_KEY = 'resiter_dashboard_token';
const LOCAL_DATA_KEY = 'resiter_dashboard_local_data';

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || '',
  data: null,
  selectedYear: 2026,
  selectedMonth: 1,
  selectedIndicatorId: 'IN-01',
  serverMode: true
};

const $ = (selector) => document.querySelector(selector);
const formatPercent = (value) => value === null || value === undefined || value === '' || Number.isNaN(Number(value)) ? '—' : `${Number(value).toFixed(2)}%`;
const toNumberOrNull = (value) => value === '' || value === null || value === undefined ? null : Number(value);
const clamp = (num, min, max) => Math.min(Math.max(num, min), max);

function setMessage(el, text = '', type = '') {
  el.textContent = text;
  el.classList.remove('error', 'ok');
  if (type) el.classList.add(type);
}

async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.token) headers.set('Authorization', `Bearer ${state.token}`);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, { ...options, headers });
  const text = await response.text();
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = { message: text }; }
  if (!response.ok) {
    const message = payload?.message || 'No fue posible completar la solicitud.';
    throw new Error(message);
  }
  return payload;
}

function ensureEntries(data) {
  data.entries ||= {};
  data.years ||= [new Date().getFullYear()];
  data.months ||= defaultMonths();
  data.indicators ||= [];
  for (const year of data.years) {
    const yearKey = String(year);
    data.entries[yearKey] ||= {};
    for (const indicator of data.indicators) {
      data.entries[yearKey][indicator.id] ||= {};
      for (const month of data.months) {
        const monthKey = String(month.id);
        data.entries[yearKey][indicator.id][monthKey] ||= { value: null, numerator: null, denominator: null, notes: '' };
      }
    }
  }
  data.indicators.sort((a, b) => Number(a.number || 0) - Number(b.number || 0));
  return data;
}

function defaultMonths() {
  return ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
    .map((name, index) => ({ id: index + 1, name, short: name.slice(0, 3).toUpperCase() }));
}

async function loadData() {
  try {
    const payload = await api('/api/data');
    state.serverMode = true;
    state.data = ensureEntries(payload.data || payload);
    localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(state.data));
  } catch (error) {
    state.serverMode = false;
    const local = localStorage.getItem(LOCAL_DATA_KEY);
    if (local) {
      state.data = ensureEntries(JSON.parse(local));
    } else {
      const response = await fetch('/data/dashboard-data.json');
      state.data = ensureEntries(await response.json());
    }
    setMessage($('#saveMessage'), 'Modo local: los cambios quedarán en este navegador hasta que conectes Netlify Functions.', 'error');
  }
  state.selectedYear = state.data.years.includes(state.selectedYear) ? state.selectedYear : state.data.years[0];
  state.selectedMonth = state.selectedMonth || 1;
  state.selectedIndicatorId = state.data.indicators[0]?.id;
  renderAll();
}

async function saveData() {
  if (!state.data) return;
  state.data.meta ||= {};
  state.data.meta.updatedAt = new Date().toISOString();
  ensureEntries(state.data);
  localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(state.data));
  if (!state.serverMode) {
    setMessage($('#saveMessage'), 'Guardado localmente en este navegador.', 'ok');
    renderAll();
    return;
  }
  try {
    await api('/api/data', { method: 'PUT', body: JSON.stringify(state.data) });
    setMessage($('#saveMessage'), 'Cambios guardados correctamente.', 'ok');
    renderAll();
  } catch (error) {
    setMessage($('#saveMessage'), error.message, 'error');
  }
}

function getEntry(year, indicatorId, month) {
  ensureEntries(state.data);
  return state.data.entries[String(year)]?.[indicatorId]?.[String(month)] || { value: null, numerator: null, denominator: null, notes: '' };
}

function getMonthValues(year, month) {
  return state.data.indicators.map((indicator) => ({ indicator, entry: getEntry(year, indicator.id, month) }));
}

function average(values) {
  const nums = values.map(v => Number(v)).filter(v => Number.isFinite(v));
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function renderAll() {
  renderShell();
  renderFilters();
  renderIndicatorSelect();
  renderKpis();
  renderCharts();
  renderTable();
  loadSelectedEntryToForm();
}

function renderShell() {
  $('#dashboardTitle').textContent = state.data?.meta?.title || 'Dashboard de Indicadores';
  const updated = state.data?.meta?.updatedAt ? new Date(state.data.meta.updatedAt) : null;
  $('#lastUpdated').textContent = updated ? `Última actualización: ${updated.toLocaleString('es-CO')}` : 'Sin actualizaciones registradas.';
}

function renderFilters() {
  const yearSelect = $('#yearSelect');
  const monthSelect = $('#monthSelect');
  yearSelect.innerHTML = state.data.years.map(year => `<option value="${year}">${year}</option>`).join('');
  monthSelect.innerHTML = state.data.months.map(month => `<option value="${month.id}">${month.name}</option>`).join('');
  yearSelect.value = state.selectedYear;
  monthSelect.value = state.selectedMonth;
}

function renderIndicatorSelect() {
  const options = state.data.indicators.map(indicator => `<option value="${indicator.id}">${indicator.number}. ${escapeHtml(indicator.name)}</option>`).join('');
  $('#indicatorSelect').innerHTML = options;
  $('#indicatorSelect').value = state.selectedIndicatorId || state.data.indicators[0]?.id;
}

function renderKpis() {
  const values = getMonthValues(state.selectedYear, state.selectedMonth).map(row => row.entry.value).filter(v => Number.isFinite(Number(v))).map(Number);
  const avg = average(values);
  const filled = values.length;
  const total = state.data.indicators.length;
  const max = values.length ? Math.max(...values) : null;
  const min = values.length ? Math.min(...values) : null;
  const cards = [
    { label: 'Promedio del mes', value: formatPercent(avg), foot: 'Solo indicadores con dato' },
    { label: 'Indicadores alimentados', value: `${filled}/${total}`, foot: `${Math.round((filled / Math.max(total, 1)) * 100)}% del panel` },
    { label: 'Mayor cumplimiento', value: formatPercent(max), foot: 'Resultado más alto del mes' },
    { label: 'Menor cumplimiento', value: formatPercent(min), foot: 'Resultado más bajo del mes' }
  ];
  $('#kpiGrid').innerHTML = cards.map(card => `
    <article class="kpi-card">
      <div class="kpi-label">${card.label}</div>
      <div class="kpi-value">${card.value}</div>
      <div class="kpi-foot">${card.foot}</div>
    </article>
  `).join('');
}

function renderCharts() {
  const selectedMonth = state.data.months.find(month => month.id === Number(state.selectedMonth));
  $('#barChartCaption').textContent = `${selectedMonth?.name || ''} ${state.selectedYear}`;
  drawBarChart($('#monthChart'), getMonthValues(state.selectedYear, state.selectedMonth), $('#barTooltip'));
  const monthlyAverages = state.data.months.map(month => {
    const values = getMonthValues(state.selectedYear, month.id).map(row => row.entry.value).filter(v => Number.isFinite(Number(v))).map(Number);
    return { label: month.short, value: average(values) };
  });
  drawLineChart($('#yearChart'), monthlyAverages, $('#lineTooltip'));
}

function renderTable() {
  const rows = getMonthValues(state.selectedYear, state.selectedMonth).map(({ indicator, entry }) => {
    const valueClass = Number.isFinite(Number(entry.value)) ? 'value-pill' : 'empty';
    return `
      <tr data-indicator-id="${indicator.id}">
        <td>${indicator.number}</td>
        <td><strong>${escapeHtml(indicator.name)}</strong><br><span class="muted">${escapeHtml(indicator.objective || '')}</span></td>
        <td><span class="badge">${escapeHtml(indicator.frequency || 'MENSUAL')}</span></td>
        <td>${escapeHtml(indicator.formula || '')}</td>
        <td class="${valueClass}">${formatPercent(entry.value)}</td>
        <td>${entry.numerator ?? '<span class="empty">—</span>'}</td>
        <td>${entry.denominator ?? '<span class="empty">—</span>'}</td>
        <td>${entry.notes ? escapeHtml(entry.notes) : '<span class="empty">Sin observación</span>'}</td>
      </tr>
    `;
  }).join('');
  $('#detailTable').innerHTML = rows;
}

function loadSelectedEntryToForm() {
  const entry = getEntry(state.selectedYear, state.selectedIndicatorId, state.selectedMonth);
  $('#indicatorSelect').value = state.selectedIndicatorId;
  $('#valueInput').value = entry.value ?? '';
  $('#numeratorInput').value = entry.numerator ?? '';
  $('#denominatorInput').value = entry.denominator ?? '';
  $('#notesInput').value = entry.notes ?? '';
}

function drawBarChart(canvas, rows, tooltip) {
  const ctx = prepareCanvas(canvas);
  const { width, height } = canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, width, height);
  const padding = { top: 20, right: 16, bottom: 42, left: 44 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const values = rows.map(row => Number(row.entry.value)).map(v => Number.isFinite(v) ? v : 0);
  const maxValue = Math.max(100, ...values, 10);
  drawAxis(ctx, padding, chartW, chartH, maxValue);
  const gap = 8;
  const barW = Math.max(12, (chartW - gap * (rows.length - 1)) / Math.max(rows.length, 1));
  const bars = [];
  rows.forEach((row, index) => {
    const value = Number(row.entry.value);
    const val = Number.isFinite(value) ? value : 0;
    const h = (val / maxValue) * chartH;
    const x = padding.left + index * (barW + gap);
    const y = padding.top + chartH - h;
    bars.push({ x, y, barW, h, row, value: val });
    const gradient = ctx.createLinearGradient(0, y, 0, y + h);
    gradient.addColorStop(0, '#176196');
    gradient.addColorStop(1, '#0f3c68');
    ctx.fillStyle = gradient;
    roundRect(ctx, x, y, barW, h, 8);
    ctx.fill();
    ctx.save();
    ctx.translate(x + barW / 2, height - 24);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#64748b';
    ctx.font = '11px system-ui';
    ctx.fillText(row.indicator.id.replace('IN-', 'I'), 0, 0);
    ctx.restore();
  });
  canvas._chartData = { type: 'bar', bars, padding, chartH, maxValue, rows };
  canvas._tooltip = tooltip;
}

function drawLineChart(canvas, points, tooltip) {
  const ctx = prepareCanvas(canvas);
  const { width, height } = canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, width, height);
  const padding = { top: 20, right: 18, bottom: 36, left: 44 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const values = points.map(p => Number(p.value)).filter(Number.isFinite);
  const maxValue = Math.max(100, ...values, 10);
  drawAxis(ctx, padding, chartW, chartH, maxValue);
  const usable = points.map((point, index) => {
    const value = Number(point.value);
    return {
      ...point,
      value: Number.isFinite(value) ? value : null,
      x: padding.left + (chartW / Math.max(points.length - 1, 1)) * index,
      y: Number.isFinite(value) ? padding.top + chartH - (value / maxValue) * chartH : null
    };
  });
  ctx.strokeStyle = '#176196';
  ctx.lineWidth = 3;
  ctx.beginPath();
  let started = false;
  usable.forEach(point => {
    if (point.value === null) return;
    if (!started) { ctx.moveTo(point.x, point.y); started = true; }
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  const pointsData = [];
  usable.forEach(point => {
    ctx.fillStyle = '#64748b';
    ctx.font = '11px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(point.label, point.x, height - 14);
    if (point.value !== null) {
      pointsData.push({ x: point.x, y: point.y, label: point.label, value: point.value });
      ctx.beginPath();
      ctx.fillStyle = '#f59e0b';
      ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.textAlign = 'left';
  canvas._chartData = { type: 'line', points: pointsData, padding, chartH, maxValue };
  canvas._tooltip = tooltip;
}

function drawAxis(ctx, padding, chartW, chartH, maxValue) {
  ctx.strokeStyle = '#dbe3ef';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#64748b';
  ctx.font = '11px system-ui';
  for (let i = 0; i <= 4; i++) {
    const y = padding.top + chartH - (chartH / 4) * i;
    const value = Math.round((maxValue / 4) * i);
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(padding.left + chartW, y);
    ctx.stroke();
    ctx.fillText(`${value}%`, 6, y + 4);
  }
}

function prepareCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.floor(rect.width * ratio);
  canvas.height = Math.floor(rect.height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return ctx;
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = clamp(radius, 0, Math.min(width, height) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function addYear() {
  const next = Math.max(...state.data.years.map(Number)) + 1;
  state.data.years.push(next);
  state.selectedYear = next;
  ensureEntries(state.data);
  renderAll();
  setMessage($('#saveMessage'), `Año ${next} agregado. Recuerda guardar cambios.`, 'ok');
}

function normalizeKey(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pickColumn(row, candidates) {
  const normalized = {};
  Object.keys(row).forEach((key) => {
    normalized[normalizeKey(key)] = row[key];
  });
  for (const candidate of candidates) {
    const value = normalized[normalizeKey(candidate)];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return '';
}

function parseExcelNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const cleaned = String(value).replace('%', '').replace(/\./g, '').replace(',', '.').trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function resolveMonthId(rawMonth, rawMonthName = '') {
  const numeric = parseExcelNumber(rawMonth);
  if (numeric && numeric >= 1 && numeric <= 12) return Number(numeric);
  const candidate = normalizeKey(rawMonth || rawMonthName);
  const found = state.data.months.find((month) =>
    normalizeKey(month.name) === candidate || normalizeKey(month.short) === candidate
  );
  return found?.id || null;
}

function resolveIndicatorId(row) {
  const explicit = String(pickColumn(row, ['Indicador_ID', 'Indicador ID', 'ID Indicador', 'Codigo', 'Código', 'ID']) || '').trim().toUpperCase();
  if (explicit && state.data.indicators.some(indicator => indicator.id === explicit)) return explicit;
  const number = parseExcelNumber(pickColumn(row, ['No', 'N°', 'Numero', 'Número']));
  if (number) {
    const byNumber = state.data.indicators.find(indicator => Number(indicator.number) === Number(number));
    if (byNumber) return byNumber.id;
  }
  const name = normalizeKey(pickColumn(row, ['Indicador', 'Nombre', 'Nombre Indicador']));
  if (name) {
    const byName = state.data.indicators.find(indicator => normalizeKey(indicator.name) === name);
    if (byName) return byName.id;
  }
  return null;
}

async function importExcel(file) {
  if (!window.XLSX) {
    setMessage($('#saveMessage'), 'No se cargó el lector de Excel. Revisa tu conexión a internet o importa JSON.', 'error');
    return;
  }
  const buffer = await file.arrayBuffer();
  const workbook = window.XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = window.XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (!rows.length) {
    setMessage($('#saveMessage'), 'El Excel no tiene filas para importar.', 'error');
    return;
  }
  ensureEntries(state.data);
  let imported = 0;
  let skipped = 0;
  rows.forEach((row) => {
    const year = parseExcelNumber(pickColumn(row, ['Año', 'Anio', 'Year'])) || state.selectedYear;
    const month = resolveMonthId(
      pickColumn(row, ['Mes_Num', 'Mes Num', 'MesNumero', 'Mes Número', 'Mes']),
      pickColumn(row, ['Mes Nombre', 'Mes'])
    );
    const indicatorId = resolveIndicatorId(row);
    if (!year || !month || !indicatorId) {
      skipped += 1;
      return;
    }
    if (!state.data.years.includes(Number(year))) {
      state.data.years.push(Number(year));
      state.data.years.sort((a, b) => Number(a) - Number(b));
    }
    ensureEntries(state.data);
    const numerator = parseExcelNumber(pickColumn(row, ['Numerador', 'Num']));
    const denominator = parseExcelNumber(pickColumn(row, ['Denominador', 'Den']));
    let value = parseExcelNumber(pickColumn(row, ['% Cumplimiento', 'Cumplimiento', 'Porcentaje', 'Valor', 'Value', '%']));
    if ((value === null || Number.isNaN(value)) && numerator !== null && denominator) {
      value = (numerator / denominator) * 100;
    }
    const entry = getEntry(Number(year), indicatorId, Number(month));
    entry.value = value !== null && Number.isFinite(value) ? Number(value.toFixed(2)) : null;
    entry.numerator = numerator;
    entry.denominator = denominator;
    entry.notes = String(pickColumn(row, ['Observación', 'Observacion', 'Notas', 'Comentario']) || '').trim();
    imported += 1;
  });
  state.selectedYear = state.data.years.includes(state.selectedYear) ? state.selectedYear : state.data.years[0];
  state.selectedMonth = state.selectedMonth || 1;
  state.selectedIndicatorId = state.data.indicators[0]?.id;
  await saveData();
  setMessage($('#saveMessage'), `Excel importado: ${imported} registros aplicados y ${skipped} filas omitidas.`, imported ? 'ok' : 'error');
}

function applyEntryForm(event) {
  event.preventDefault();
  const indicatorId = $('#indicatorSelect').value;
  state.selectedIndicatorId = indicatorId;
  const numerator = toNumberOrNull($('#numeratorInput').value);
  const denominator = toNumberOrNull($('#denominatorInput').value);
  let value = toNumberOrNull($('#valueInput').value);
  if ((value === null || Number.isNaN(value)) && numerator !== null && denominator) {
    value = (numerator / denominator) * 100;
  }
  if (value !== null && !Number.isFinite(value)) value = null;
  const entry = getEntry(state.selectedYear, indicatorId, state.selectedMonth);
  entry.value = value;
  entry.numerator = numerator;
  entry.denominator = denominator;
  entry.notes = $('#notesInput').value.trim();
  renderAll();
  setMessage($('#saveMessage'), 'Dato aplicado en pantalla. Presiona “Guardar cambios” para persistirlo.', 'ok');
}

function addIndicator(event) {
  event.preventDefault();
  const name = $('#newIndicatorName').value.trim();
  if (!name) {
    setMessage($('#saveMessage'), 'El nuevo indicador necesita nombre.', 'error');
    return;
  }
  const nextNumber = Math.max(0, ...state.data.indicators.map(ind => Number(ind.number) || 0)) + 1;
  const id = `IN-${String(nextNumber).padStart(2, '0')}`;
  state.data.indicators.push({
    id,
    number: nextNumber,
    name,
    objective: $('#newIndicatorObjective').value.trim(),
    formula: $('#newIndicatorFormula').value.trim(),
    frequency: $('#newIndicatorFrequency').value,
    target: toNumberOrNull($('#newIndicatorTarget').value) ?? 100,
    unit: '%'
  });
  state.selectedIndicatorId = id;
  ensureEntries(state.data);
  event.target.reset();
  $('#newIndicatorTarget').value = 100;
  renderAll();
  setMessage($('#saveMessage'), `Indicador ${id} agregado. Recuerda guardar cambios.`, 'ok');
}

function initEvents() {
  $('#loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    setMessage($('#loginMessage'), 'Validando acceso...');
    try {
      const payload = await api('/api/login', {
        method: 'POST',
        body: JSON.stringify({ password: $('#password').value })
      });
      state.token = payload.token;
      sessionStorage.setItem(TOKEN_KEY, state.token);
      $('#loginView').classList.add('hidden');
      $('#appView').classList.remove('hidden');
      await loadData();
    } catch (error) {
      setMessage($('#loginMessage'), error.message, 'error');
    }
  });

  $('#logoutBtn').addEventListener('click', () => {
    state.token = '';
    sessionStorage.removeItem(TOKEN_KEY);
    $('#appView').classList.add('hidden');
    $('#loginView').classList.remove('hidden');
    $('#password').value = '';
  });
  $('#clearDataBtn').addEventListener('click', async () => {
    if (!confirm('¿Limpiar todos los datos guardados? Esto no se puede deshacer.')) return;
    try {
      if (state.serverMode) {
        await api('/api/data', { method: 'DELETE' });
      }
    } catch { }
    localStorage.removeItem(LOCAL_DATA_KEY);
    location.reload();
  });
  $('#yearSelect').addEventListener('change', (e) => { state.selectedYear = Number(e.target.value); renderAll(); });
  $('#monthSelect').addEventListener('change', (e) => { state.selectedMonth = Number(e.target.value); renderAll(); });
  $('#indicatorSelect').addEventListener('change', (e) => { state.selectedIndicatorId = e.target.value; loadSelectedEntryToForm(); });
  $('#entryForm').addEventListener('submit', applyEntryForm);
  $('#indicatorForm').addEventListener('submit', addIndicator);
  $('#addYearBtn').addEventListener('click', addYear);
  $('#saveBtn').addEventListener('click', saveData);
  $('#excelFile').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (file) await importExcel(file);
    event.target.value = '';
  });
  $('#detailTable').addEventListener('click', (event) => {
    const row = event.target.closest('tr[data-indicator-id]');
    if (!row) return;
    state.selectedIndicatorId = row.dataset.indicatorId;
    loadSelectedEntryToForm();
    document.querySelector('#entryForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  window.addEventListener('resize', () => state.data && renderCharts());

  const monthChart = $('#monthChart');
  const yearChart = $('#yearChart');

  monthChart.addEventListener('mousemove', (e) => handleChartTooltip(e, monthChart));
  monthChart.addEventListener('mouseleave', () => hideChartTooltip(monthChart));
  yearChart.addEventListener('mousemove', (e) => handleChartTooltip(e, yearChart));
  yearChart.addEventListener('mouseleave', () => hideChartTooltip(yearChart));
}

async function boot() {
  initEvents();
  if (state.token) {
    $('#loginView').classList.add('hidden');
    $('#appView').classList.remove('hidden');
    await loadData();
  }
}

boot();

function handleChartTooltip(e, canvas) {
  const tooltip = canvas._tooltip;
  if (!tooltip || !canvas._chartData) return;
  const canvasRect = canvas.getBoundingClientRect();
  const cardRect = canvas.parentElement.getBoundingClientRect();
  const x = e.clientX - canvasRect.left;
  const y = e.clientY - canvasRect.top;
  const data = canvas._chartData;
  let found = null;

  if (data.type === 'bar') {
    for (const bar of data.bars) {
      if (x >= bar.x && x <= bar.x + bar.barW && y >= bar.y && y <= bar.y + bar.h) {
        found = { indicator: bar.row.indicator, value: bar.value };
        break;
      }
    }
  } else if (data.type === 'line') {
    for (const pt of data.points) {
      const dist = Math.sqrt((x - pt.x) ** 2 + (y - pt.y) ** 2);
      if (dist < 12) {
        found = { label: pt.label, value: pt.value };
        break;
      }
    }
  }

  if (found) {
    tooltip.classList.remove('hidden');
    if (data.type === 'bar') {
      tooltip.innerHTML = `<strong>${found.indicator.name}</strong><br>${found.indicator.id}: ${formatPercent(found.value)}`;
    } else {
      tooltip.innerHTML = `<strong>${found.label}</strong><br>Promedio: ${formatPercent(found.value)}`;
    }
    const ttRect = tooltip.getBoundingClientRect();
    let left = e.clientX - cardRect.left - ttRect.width / 2;
    left = Math.max(4, Math.min(left, cardRect.width - ttRect.width - 4));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${e.clientY - cardRect.top - ttRect.height - 10}px`;
  } else {
    tooltip.classList.add('hidden');
  }
}

function hideChartTooltip(canvas) {
  if (canvas._tooltip) canvas._tooltip.classList.add('hidden');
}
