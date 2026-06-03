/**
 * Data editor UI — browse tables and CRUD rows.
 */
export function initDataEditor({ api, $, show, hide }) {
  const state = {
    slug: null,
    table: null,
    schema: null,
    page: 1,
    primaryKey: 'id',
  };

  const els = {
    connSelect: $('#data-connection'),
    tableSelect: $('#data-table'),
    searchInput: $('#data-search'),
    rowsWrap: $('#data-rows-table'),
    pagination: $('#data-pagination'),
    breadcrumb: $('#data-breadcrumb'),
    recordDialog: $('#record-dialog'),
    recordForm: $('#record-form'),
    recordFields: $('#record-fields'),
    recordTitle: $('#record-dialog-title'),
  };

  async function loadConnections() {
    const connections = await api('/connections');
    els.connSelect.innerHTML =
      '<option value="">Select connection…</option>' +
      connections
        .map((c) => `<option value="${c.slug}">${c.slug} (${c.type})</option>`)
        .join('');
  }

  async function onConnectionChange() {
    state.slug = els.connSelect.value || null;
    state.table = null;
    els.tableSelect.innerHTML = '<option value="">Select table…</option>';
    els.tableSelect.disabled = !state.slug;
    els.rowsWrap.innerHTML = '';
    els.pagination.innerHTML = '';
    updateBreadcrumb();

    if (!state.slug) return;

    const tables = await api(`/data/${state.slug}/tables`);
    els.tableSelect.innerHTML =
      '<option value="">Select table…</option>' +
      tables.map((t) => `<option value="${t}">${t}</option>`).join('');
    els.tableSelect.disabled = false;
  }

  async function onTableChange() {
    state.table = els.tableSelect.value || null;
    state.page = 1;
    updateBreadcrumb();
    if (state.table) {
      state.schema = await api(`/data/${state.slug}/tables/${state.table}/schema`);
      state.primaryKey = state.schema.primaryKey;
      await loadRows();
    } else {
      els.rowsWrap.innerHTML = '';
      els.pagination.innerHTML = '';
    }
  }

  function updateBreadcrumb() {
    const parts = ['Data editor'];
    if (state.slug) parts.push(state.slug);
    if (state.table) parts.push(state.table);
    els.breadcrumb.textContent = parts.join(' › ');
  }

  async function loadRows() {
    const search = els.searchInput.value.trim();
    const qs = new URLSearchParams({
      page: String(state.page),
      limit: '25',
    });
    if (search) qs.set('search', search);

    const data = await api(
      `/data/${state.slug}/tables/${state.table}/rows?${qs}`,
    );
    state.primaryKey = data.primaryKey;

    if (!data.rows.length) {
      els.rowsWrap.innerHTML = '<p class="muted">No rows</p>';
    } else {
      const cols = Object.keys(data.rows[0]);
      const headers = [...cols, 'Actions'];
      const body = data.rows.map((row) => {
        const id = row[data.primaryKey];
        const cells = cols.map((c) => escapeHtml(formatCell(row[c])));
        cells.push(
          `<span class="actions">
            <button type="button" class="edit-row" data-id="${escapeAttr(id)}">Edit</button>
            <button type="button" class="delete-row danger" data-id="${escapeAttr(id)}">Delete</button>
          </span>`,
        );
        return cells;
      });
      renderDataTable(els.rowsWrap, headers, body);
      bindRowActions();
    }

    const totalPages = Math.max(1, Math.ceil(data.total / data.limit));
    els.pagination.innerHTML = `
      <span class="muted">${data.total} row(s) · page ${data.page} of ${totalPages}</span>
      <button type="button" id="data-prev" ${data.page <= 1 ? 'disabled' : ''}>Previous</button>
      <button type="button" id="data-next" ${data.page >= totalPages ? 'disabled' : ''}>Next</button>
    `;
    $('#data-prev')?.addEventListener('click', () => {
      state.page -= 1;
      loadRows();
    });
    $('#data-next')?.addEventListener('click', () => {
      state.page += 1;
      loadRows();
    });
  }

  function renderDataTable(container, headers, rows) {
    const thead = `<tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr>`;
    const tbody = rows
      .map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`)
      .join('');
    container.innerHTML = `<table><thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
  }

  function bindRowActions() {
    els.rowsWrap.querySelectorAll('.edit-row').forEach((btn) => {
      btn.addEventListener('click', () => openRecordDialog(btn.dataset.id));
    });
    els.rowsWrap.querySelectorAll('.delete-row').forEach((btn) => {
      btn.addEventListener('click', () => deleteRow(btn.dataset.id));
    });
  }

  async function openRecordDialog(id) {
    const isEdit = id != null;
    els.recordTitle.textContent = isEdit ? 'Edit row' : 'Add row';
    els.recordFields.innerHTML = '';
    els.recordForm.dataset.rowId = id ?? '';

    const fields = state.schema.columns;
    let values = {};

    if (isEdit) {
      values = await api(
        `/data/${state.slug}/tables/${state.table}/rows/${encodeURIComponent(id)}`,
      );
    }

    for (const col of fields) {
      const name = col.name;
      if (isEdit && name === state.primaryKey) {
        els.recordFields.innerHTML += `
          <label>${name} (primary key)
            <input name="${name}" value="${escapeAttr(values[name])}" readonly>
          </label>`;
        continue;
      }
      const val = values[name] ?? '';
      const inputType = guessInputType(name, val);
      els.recordFields.innerHTML += `
        <label>${name}
          <input name="${name}" type="${inputType}" value="${escapeAttr(val)}">
        </label>`;
    }

    els.recordDialog.showModal();
  }

  function guessInputType(name, val) {
    if (name.includes('email')) return 'email';
    if (name.includes('password')) return 'password';
    if (typeof val === 'number') return 'number';
    if (String(val).match(/^\d{4}-\d{2}-\d{2}/)) return 'datetime-local';
    return 'text';
  }

  els.recordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(els.recordForm);
    const body = {};
    for (const col of state.schema.columns) {
      const name = col.name;
      if (fd.has(name)) {
        body[name] = fd.get(name);
      }
    }

    const id = els.recordForm.dataset.rowId;
    try {
      if (id) {
        await api(
          `/data/${state.slug}/tables/${state.table}/rows/${encodeURIComponent(id)}`,
          { method: 'PUT', body: JSON.stringify(body) },
        );
      } else {
        await api(`/data/${state.slug}/tables/${state.table}/rows`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
      }
      els.recordDialog.close();
      await loadRows();
    } catch (err) {
      alert(err.message);
    }
  });

  async function deleteRow(id) {
    if (!confirm(`Delete row ${id}?`)) return;
    try {
      await api(
        `/data/${state.slug}/tables/${state.table}/rows/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      await loadRows();
    } catch (err) {
      alert(err.message);
    }
  }

  $('#data-add-row')?.addEventListener('click', () => {
    if (!state.table) {
      alert('Select a table first');
      return;
    }
    openRecordDialog(null);
  });

  $('#data-refresh-rows')?.addEventListener('click', () => loadRows());
  $('#data-search-btn')?.addEventListener('click', () => {
    state.page = 1;
    loadRows();
  });
  els.searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      state.page = 1;
      loadRows();
    }
  });
  $('#cancel-record-dialog')?.addEventListener('click', () => els.recordDialog.close());

  els.connSelect?.addEventListener('change', onConnectionChange);
  els.tableSelect?.addEventListener('change', onTableChange);

  return {
    async open() {
      await loadConnections();
      state.slug = null;
      state.table = null;
      els.tableSelect.disabled = true;
      els.rowsWrap.innerHTML = '<p class="muted">Select a connection and table to edit data.</p>';
      els.pagination.innerHTML = '';
      updateBreadcrumb();
    },
  };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, '&quot;');
}

function formatCell(value) {
  if (value == null) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}
