function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function rowToXml(row) {
  const parts = Object.entries(row).map(
    ([key, value]) => `<${key}>${escapeXml(value)}</${key}>`,
  );
  return `<result>${parts.join('')}</result>`;
}

export function renderXml(res, data) {
  const rows = Array.isArray(data) ? data : [data];
  const inner = rows.map(rowToXml).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<results>\n${inner}\n</results>`;
  res.type('application/xml').send(xml);
}
