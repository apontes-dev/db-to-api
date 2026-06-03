const metrics = {
  totalRequests: 0,
  totalErrors: 0,
  totalDurationMs: 0,
  byDataset: new Map(),
  recentHour: [],
};

const HOUR_MS = 60 * 60 * 1000;

export function recordRequest({ dataset, durationMs, statusCode, path }) {
  metrics.totalRequests += 1;
  metrics.totalDurationMs += durationMs;

  if (statusCode >= 400) {
    metrics.totalErrors += 1;
  }

  if (!metrics.byDataset.has(dataset)) {
    metrics.byDataset.set(dataset, {
      requests: 0,
      errors: 0,
      durationMs: 0,
    });
  }
  const ds = metrics.byDataset.get(dataset);
  ds.requests += 1;
  ds.durationMs += durationMs;
  if (statusCode >= 400) {
    ds.errors += 1;
  }

  const now = Date.now();
  metrics.recentHour.push({ t: now, dataset, durationMs, statusCode, path });
  metrics.recentHour = metrics.recentHour.filter((e) => now - e.t < HOUR_MS);
}

export function getMetricsSummary() {
  const avgMs =
    metrics.totalRequests > 0
      ? Math.round(metrics.totalDurationMs / metrics.totalRequests)
      : 0;

  const byDataset = {};
  for (const [slug, data] of metrics.byDataset) {
    byDataset[slug] = {
      requests: data.requests,
      errors: data.errors,
      avgMs: data.requests > 0 ? Math.round(data.durationMs / data.requests) : 0,
    };
  }

  const timeline = bucketTimeline(metrics.recentHour);

  return {
    totalRequests: metrics.totalRequests,
    totalErrors: metrics.totalErrors,
    avgResponseMs: avgMs,
    byDataset,
    timeline,
  };
}

function bucketTimeline(events, buckets = 12) {
  const now = Date.now();
  const span = HOUR_MS;
  const size = span / buckets;
  const counts = Array.from({ length: buckets }, (_, i) => ({
    label: new Date(now - span + i * size).toISOString().slice(11, 16),
    requests: 0,
    errors: 0,
  }));

  for (const e of events) {
    const idx = Math.min(
      buckets - 1,
      Math.max(0, Math.floor((e.t - (now - span)) / size)),
    );
    counts[idx].requests += 1;
    if (e.statusCode >= 400) {
      counts[idx].errors += 1;
    }
  }
  return counts;
}
