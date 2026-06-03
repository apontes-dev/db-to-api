/**
 * Detailed request logs with full inspection modal.
 */
export function initLogsView({ api, $ }) {
  let logsCache = [];

  function renderTable(container, headers, rows) {
    if (!rows.length) {
      container.innerHTML = '<p class="muted">No logs</p>';
      return;
    }
    const thead = `<tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr>`;
    const tbody = rows
      .map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`)
      .join('');
    container.innerHTML = `<table><thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  async function showLogDetail(id) {
    const log = await api(`/logs/${id}`);
    const dialog = $('#log-detail-dialog');
    const pre = $('#log-detail-json');
    pre.textContent = JSON.stringify(log, null, 2);
    dialog.showModal();
  }

  async function loadLogs() {
    const level = $('#log-level-filter').value;
    const type = $('#log-type-filter')?.value ?? '';
    const search = $('#log-search').value;
    const qs = new URLSearchParams({ limit: '200' });
    if (level) qs.set('level', level);
    if (type) qs.set('type', type);
    if (search) qs.set('search', search);

    logsCache = await api(`/logs?${qs}`);
    renderTable(
      $('#logs-table'),
      ['Time', 'Type', 'Method', 'Path', 'Status', 'ms', ''],
      logsCache.map((l) => [
        new Date(l.timestamp).toLocaleString(),
        `<span class="badge">${l.type ?? 'api'}</span>`,
        l.method ?? '—',
        `<span class="log-path" title="${escapeHtml(l.url)}">${escapeHtml(l.path ?? l.url)}</span>`,
        l.statusCode,
        l.durationMs,
        `<button type="button" class="view-log" data-id="${l.id}">Details</button>`,
      ]),
    );

    $('#logs-table').querySelectorAll('.view-log').forEach((btn) => {
      btn.addEventListener('click', () => showLogDetail(btn.dataset.id));
    });
  }

  $('#refresh-logs')?.addEventListener('click', loadLogs);
  $('#log-level-filter')?.addEventListener('change', loadLogs);
  $('#log-type-filter')?.addEventListener('change', loadLogs);
  $('#log-search')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadLogs();
  });
  $('#close-log-detail')?.addEventListener('click', () => $('#log-detail-dialog').close());

  return { loadLogs };
}
