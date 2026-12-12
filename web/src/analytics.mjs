// The Java API exposes history as human-readable strings, not structured records.
// Preserve the original text for details; only calculate scores from valid values.
export function parseHistory(line) {
  const [header, ...details] = String(line).split(/\r?\n/);
  const match = header.match(/^#(\d+) \| (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) IST \| (.*?) \| (.*) \| (N\/A|\d+(?:\.\d+)?%)$/);
  const role = match?.[4].match(/^(.*) \((.*)\)$/);
  const skillLine = details.join('\n').match(/^Matched: (.*?) \| Missing: (.*)$/s);
  const skills = value => !value || value === '(none)' ? [] : value.split(', ');
  const score = match && match[5] !== 'N/A' ? Number.parseFloat(match[5]) : null;
  return {
    id: match?.[1] ?? header, candidate: match?.[3] ?? 'Analysis',
    title: role?.[1] ?? match?.[4] ?? header, company: role?.[2] ?? '',
    time: match?.[2] ?? '', score: Number.isFinite(score) && score >= 0 && score <= 100 ? score : null,
    matched: skills(skillLine?.[1]), missing: skills(skillLine?.[2]), raw: String(line),
  };
}

export function summarize(workspace, history) {
  const rows = (history ?? []).map(parseHistory);
  const numeric = rows.filter(row => row.score !== null);
  const best = new Map();
  for (const row of numeric) {
    const key = row.title + '\u0000' + row.company;
    if (!best.has(key) || best.get(key).score < row.score) best.set(key, row);
  }
  return {
    resumes: workspace?.resumes?.length ?? 0,
    jobs: workspace?.jobs?.length ?? 0,
    analyses: rows.length,
    average: numeric.length ? numeric.reduce((sum, row) => sum + row.score, 0) / numeric.length : null,
    rows, recent: rows.slice(0, 5),
    trend: numeric.slice(0, 12).reverse(),
    best: [...best.values()].sort((a, b) => b.score - a.score).slice(0, 3),
  };
}

export function displayScore(score, places = 0) {
  return Number.isFinite(score) ? score.toFixed(places) + '%' : 'N/A';
}

export function scoreTone(score) {
  return score === null || !Number.isFinite(score) ? 'neutral' : score >= 80 ? 'success' : score >= 50 ? 'warning' : 'danger';
}
