/**
 * REST graph with connection filter and endpoint detail panel.
 */
export function initGraphView({ api, $ }) {
  let graphNetwork = null;
  let endpointIndex = new Map();

  const els = {
    connSelect: $('#graph-connection'),
    detail: $('#graph-endpoint-detail'),
    container: $('#rest-graph'),
  };

  async function loadConnections() {
    const list = await api('/connections');
    const current = els.connSelect.value;
    els.connSelect.innerHTML =
      '<option value="">All connections</option>' +
      list.map((c) => `<option value="${c.slug}">${c.slug}</option>`).join('');
    if (current) {
      els.connSelect.value = current;
    }
  }

  async function loadGraph() {
    const slug = els.connSelect.value;
    const qs = slug ? `?slug=${encodeURIComponent(slug)}` : '';
    const data = await api(`/rest-graph${qs}`);

    endpointIndex = new Map();
    for (const ep of data.endpoints ?? []) {
      endpointIndex.set(ep.operationId, ep);
    }

    const groupStyles = {
      root: { color: { background: '#6366f1' }, font: { color: '#fff' } },
      dataset: { color: { background: '#3b82f6' }, font: { color: '#fff' } },
      table: { color: { background: '#0ea5e9' }, font: { color: '#fff' } },
      endpoint: { color: { background: '#334155' }, font: { color: '#e2e8f0' }, shape: 'box' },
      error: { color: { background: '#ef4444' }, font: { color: '#fff' } },
    };

    const visNodes = new vis.DataSet(
      data.nodes.map((n) => ({
        ...n,
        ...(groupStyles[n.group] ?? {}),
      })),
    );
    const visEdges = new vis.DataSet(data.edges);

    if (graphNetwork) {
      graphNetwork.destroy();
    }
    graphNetwork = new vis.Network(
      els.container,
      { nodes: visNodes, edges: visEdges },
      {
        layout: { hierarchical: { direction: 'UD', sortMethod: 'directed' } },
        physics: { enabled: false },
        interaction: { hover: true, selectConnectedEdges: false },
        nodes: { font: { color: '#e7ecf3' } },
        edges: { color: { color: '#475569' } },
      },
    );

    graphNetwork.on('click', (params) => {
      if (!params.nodes.length) {
        return;
      }
      const nodeId = params.nodes[0];
      if (!nodeId.startsWith('ep:')) {
        els.detail.innerHTML = '<p class="muted">Select an endpoint node for details.</p>';
        return;
      }
      const opId = nodeId.split(':').slice(3).join(':');
      const ep = endpointIndex.get(opId) ?? findEndpointByNode(nodeId, data.endpoints);
      if (ep) {
        renderEndpointDetail(ep);
      }
    });

    els.detail.innerHTML = data.error
      ? `<p class="error">${data.error}</p>`
      : '<p class="muted">Click an endpoint node to see method, path, authorization, and parameters.</p>';
  }

  function findEndpointByNode(nodeId, endpoints) {
    const suffix = nodeId.replace(/^ep:[^:]+:[^:]+:/, '');
    return endpoints?.find((e) => e.operationId === suffix);
  }

  function renderEndpointDetail(ep) {
    const auth = ep.authorization ?? {};
    els.detail.innerHTML = `
      <h3>${ep.method} <code>${ep.path}</code></h3>
      <p>${ep.summary ?? ''}</p>
      <dl class="detail-dl">
        <dt>Authorization</dt>
        <dd><strong>${auth.type ?? '—'}</strong> — ${auth.description ?? auth.name ?? ''}</dd>
        <dt>Dataset</dt><dd>${ep.dataset} / ${ep.resource}</dd>
        ${ep.pathParams?.length ? `<dt>Path params</dt><dd>${ep.pathParams.join(', ')}</dd>` : ''}
        ${ep.queryParams?.length ? `<dt>Query params</dt><dd>${ep.queryParams.join(', ')}</dd>` : ''}
        ${ep.requestBody ? `<dt>Request body</dt><dd>${ep.requestBody}</dd>` : ''}
        <dt>Responses</dt><dd><pre>${JSON.stringify(ep.responses, null, 2)}</pre></dd>
      </dl>
      <p><a href="/docs/?dataset=${encodeURIComponent(ep.dataset)}" target="_blank" rel="noopener">Open in Swagger ↗</a></p>
    `;
  }

  $('#refresh-graph')?.addEventListener('click', loadGraph);
  $('#graph-regenerate')?.addEventListener('click', loadGraph);
  els.connSelect?.addEventListener('change', loadGraph);

  return {
    async open() {
      await loadConnections();
      await loadGraph();
    },
  };
}
