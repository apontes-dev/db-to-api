import { initDataEditor } from './data-editor.js';

const API = '/admin/api';

let timelineChart = null;
let graphNetwork = null;
let dataEditor = null;

async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    throw new Error(data?.error ?? res.statusText);
  }
  return data;
}

function $(sel) {
  return document.querySelector(sel);
}

function show(el) {
  el.classList.remove('hidden');
}

function hide(el) {
  el.classList.add('hidden');
}

async function checkAuth() {
  try {
    const me = await api('/auth/me');
    return me;
  } catch {
    return null;
  }
}

function showApp(username) {
  hide($('#login-screen'));
  show($('#app-screen'));
  $('#user-label').textContent = username;
}

function showLogin() {
  show($('#login-screen'));
  hide($('#app-screen'));
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const errEl = $('#login-error');
  errEl.classList.add('hidden');
  try {
    const data = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: fd.get('username'),
        password: fd.get('password'),
      }),
    });
    showApp(data.username);
    await loadDashboard();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
});

$('#logout-btn').addEventListener('click', async () => {
  await api('/auth/logout', { method: 'POST' });
  showLogin();
});

document.querySelectorAll('.nav').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const view = btn.dataset.view;
    document.querySelectorAll('.view').forEach((v) => hide(v));
    show($(`#view-${view}`));
    if (view === 'dashboard') loadDashboard();
    if (view === 'connections') loadConnections();
    if (view === 'logs') loadLogs();
    if (view === 'graph') loadGraph();
    if (view === 'stats') loadDbStats();
    if (view === 'data') {
      if (!dataEditor) dataEditor = initDataEditor({ api, $, show, hide });
      dataEditor.open();
    }
  });
});

function renderTable(container, headers, rows) {
  if (!rows.length) {
    container.innerHTML = '<p class="muted">No data</p>';
    return;
  }
  const thead = `<tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr>`;
  const tbody = rows
    .map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('');
  container.innerHTML = `<table><thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
}

async function loadDashboard() {
  const data = await api('/dashboard');
  const m = data.metrics;
  $('#dashboard-cards').innerHTML = `
    <div class="stat-card"><span class="muted">Connections</span><strong>${data.connections}</strong></div>
    <div class="stat-card"><span class="muted">Total requests</span><strong>${m.totalRequests}</strong></div>
    <div class="stat-card"><span class="muted">Errors</span><strong>${m.totalErrors}</strong></div>
    <div class="stat-card"><span class="muted">Avg response</span><strong>${m.avgResponseMs}ms</strong></div>
  `;

  const ctx = $('#timeline-chart');
  if (timelineChart) timelineChart.destroy();
  timelineChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: m.timeline.map((b) => b.label),
      datasets: [
        {
          label: 'Requests',
          data: m.timeline.map((b) => b.requests),
          borderColor: '#3b82f6',
          tension: 0.3,
        },
        {
          label: 'Errors',
          data: m.timeline.map((b) => b.errors),
          borderColor: '#ef4444',
          tension: 0.3,
        },
      ],
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: '#8b9cb3' } } },
      scales: {
        x: { ticks: { color: '#8b9cb3' } },
        y: { ticks: { color: '#8b9cb3' } },
      },
    },
  });

  renderTable(
    $('#dashboard-logs'),
    ['Time', 'Level', 'Path', 'Status', 'ms'],
    data.logs.map((l) => [
      new Date(l.timestamp).toLocaleString(),
      `<span class="badge ${l.level === 'error' ? 'err' : 'ok'}">${l.level}</span>`,
      l.path ?? '—',
      l.statusCode,
      l.durationMs,
    ]),
  );
}

async function loadConnections() {
  const list = await api('/connections');
  renderTable(
    $('#connections-table'),
    ['Slug', 'Type', 'Database', 'Host', 'Actions'],
    list.map((c) => [
      c.slug,
      c.type,
      c.name,
      c.type === 'sqlite' ? '—' : `${c.server}:${c.port}`,
      `<span class="actions">
        <button type="button" data-test="${c.slug}">Test</button>
        <button type="button" data-edit="${c.slug}">Edit</button>
        <button type="button" data-delete="${c.slug}">Delete</button>
      </span>`,
    ]),
  );

  $('#connections-table').querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openConnectionDialog(btn.dataset.edit));
  });
  $('#connections-table').querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', () => deleteConnection(btn.dataset.delete));
  });
  $('#connections-table').querySelectorAll('[data-test]').forEach((btn) => {
    btn.addEventListener('click', () => testConnection(btn.dataset.test));
  });
}

async function loadLogs() {
  const level = $('#log-level-filter').value;
  const search = $('#log-search').value;
  const qs = new URLSearchParams({ limit: '200' });
  if (level) qs.set('level', level);
  if (search) qs.set('search', search);
  const logs = await api(`/logs?${qs}`);
  renderTable(
    $('#logs-table'),
    ['Time', 'Level', 'Dataset', 'Path', 'Status', 'ms'],
    logs.map((l) => [
      new Date(l.timestamp).toLocaleString(),
      `<span class="badge ${l.level === 'error' ? 'err' : 'ok'}">${l.level}</span>`,
      l.dataset ?? '—',
      l.path ?? '—',
      l.statusCode,
      l.durationMs,
    ]),
  );
}

$('#refresh-logs').addEventListener('click', loadLogs);
$('#log-level-filter').addEventListener('change', loadLogs);
$('#log-search').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') loadLogs();
});

async function loadGraph() {
  const { nodes, edges } = await api('/rest-graph');
  const container = $('#rest-graph');

  const groupStyles = {
    root: { color: { background: '#6366f1' }, font: { color: '#fff' } },
    dataset: { color: { background: '#3b82f6' }, font: { color: '#fff' } },
    table: { color: { background: '#0ea5e9' }, font: { color: '#fff' } },
    endpoint: { color: { background: '#334155' }, font: { color: '#e2e8f0' }, shape: 'box' },
  };

  const visNodes = new vis.DataSet(
    nodes.map((n) => ({
      ...n,
      ...groupStyles[n.group],
    })),
  );
  const visEdges = new vis.DataSet(edges);

  if (graphNetwork) graphNetwork.destroy();
  graphNetwork = new vis.Network(
    container,
    { nodes: visNodes, edges: visEdges },
    {
      layout: { hierarchical: { direction: 'UD', sortMethod: 'directed' } },
      physics: { enabled: false },
      interaction: { hover: true },
      nodes: { font: { color: '#e7ecf3' } },
      edges: { color: { color: '#475569' } },
    },
  );
}

$('#refresh-graph').addEventListener('click', loadGraph);

async function loadDbStats() {
  const panel = $('#db-stats-panel');
  panel.innerHTML = '<p class="muted">Loading…</p>';
  const stats = await api('/stats/databases');
  panel.innerHTML = stats
    .map((s) => {
      if (s.status === 'error') {
        return `<div class="db-stat-card"><h3>${s.slug}</h3><p class="error">${s.message}</p></div>`;
      }
      const rows = s.tables
        .map((t) => `<tr><td>${t.name}</td><td>${t.rowCount?.toLocaleString() ?? '—'}</td></tr>`)
        .join('');
      return `<div class="db-stat-card">
        <h3>${s.slug} <span class="muted">(${s.type})</span></h3>
        <p>${s.resourceCount} resources · sampled ${s.sampledTables} · probe ${s.latencyMs}ms</p>
        <table><thead><tr><th>Table</th><th>Rows (est.)</th></tr></thead><tbody>${rows}</tbody></table>
      </div>`;
    })
    .join('');
}

$('#refresh-stats').addEventListener('click', loadDbStats);

const dialog = $('#connection-dialog');
const form = $('#connection-form');

$('#add-connection-btn').addEventListener('click', () => openConnectionDialog());
$('#cancel-dialog').addEventListener('click', () => dialog.close());

async function openConnectionDialog(slug) {
  form.reset();
  form.slug.value = slug ?? '';
  $('#dialog-title').textContent = slug ? 'Edit connection' : 'Add connection';

  if (slug) {
    const c = await api(`/connections/${slug}`);
    form.displayName.value = c.slug;
    form.type.value = c.type;
    form.name.value = c.name;
    form.server.value = c.server ?? 'localhost';
    form.port.value = c.port ?? '';
    form.username.value = c.username ?? '';
    form.ttl.value = c.ttl;
    form.tableBlacklist.value = (c.tableBlacklist ?? []).join(', ');
    form.columnBlacklist.value = (c.columnBlacklist ?? []).join(', ');
    form.displayName.disabled = true;
  } else {
    form.displayName.disabled = false;
    form.type.value = 'mysql';
    form.port.value = '3306';
  }
  dialog.showModal();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  const payload = {
    type: fd.get('type'),
    name: fd.get('name'),
    server: fd.get('server'),
    port: fd.get('port') ? Number(fd.get('port')) : undefined,
    username: fd.get('username'),
    password: fd.get('password') || undefined,
    ttl: Number(fd.get('ttl')) || 3600,
    table_blacklist: splitList(fd.get('tableBlacklist')),
    column_blacklist: splitList(fd.get('columnBlacklist')),
  };

  try {
    if (form.slug.value) {
      await api(`/connections/${form.slug.value}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } else {
      await api('/connections', {
        method: 'POST',
        body: JSON.stringify({ connectionName: fd.get('displayName'), ...payload }),
      });
    }
    dialog.close();
    await loadConnections();
  } catch (err) {
    alert(err.message);
  }
});

function splitList(str) {
  return String(str ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function deleteConnection(slug) {
  if (!confirm(`Delete connection "${slug}"?`)) return;
  await api(`/connections/${slug}`, { method: 'DELETE' });
  await loadConnections();
}

async function testConnection(slug) {
  const r = await api(`/connections/${slug}/test`, { method: 'POST' });
  alert(r.ok ? `Connected (${r.latencyMs}ms)` : `Failed: ${r.message}`);
}

(async () => {
  const me = await checkAuth();
  if (me) {
    showApp(me.username);
    await loadDashboard();
  } else {
    showLogin();
  }
})();
