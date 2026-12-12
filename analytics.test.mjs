import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHistory, summarize, displayScore, scoreTone } from '../web/src/analytics.mjs';

const entry = (id, score, title = 'Java Developer', company = 'Example Co', skills = 'Java, Git') =>
  `#${id} | 2026-12-08 12:00:00 IST | Alex Morgan | ${title} (${company}) | ${score}\nMatched: ${skills} | Missing: SQL`;

test('parse the Java history format and preserve exact scores and skills', () => {
  const item = parseHistory(entry(3, '66.67%'));
  assert.deepEqual([item.id, item.candidate, item.title, item.company, item.time, item.score], ['3', 'Alex Morgan', 'Java Developer', 'Example Co', '2026-12-08 12:00:00', 66.67]);
  assert.deepEqual(item.matched, ['Java', 'Git']);
  assert.deepEqual(item.missing, ['SQL']);
});
test('unavailable and malformed scores do not become zero', () => {
  assert.equal(parseHistory(entry(3, 'N/A', 'Engineer', 'Example Co', '(none)')).score, null);
  assert.deepEqual(parseHistory(entry(3, 'N/A', 'Engineer', 'Example Co', '(none)')).matched, []);
  assert.equal(parseHistory('unrecognized record').score, null);
  assert.equal(parseHistory(entry(1, '101%')).score, null);
});
test('dashboard uses real history and workspace counts, excludes N/A from mean', () => {
  const stats = summarize({resumes:[{}],jobs:[{},{}]}, [entry(4,'N/A'),entry(3,'80%'),entry(2,'40%'),entry(1,'90%','Analyst')]);
  assert.deepEqual([stats.resumes,stats.jobs,stats.analyses,stats.average],[1,2,4,70]);
  assert.deepEqual(stats.trend.map(r=>r.score),[90,40,80]);
  assert.deepEqual(stats.best.map(r=>r.score),[90,80]);
});
test('empty dashboard and consistent score semantics', () => {
  assert.equal(summarize(null, []).average,null);
  assert.equal(displayScore(null),'N/A');
  assert.equal(displayScore(66.67,2),'66.67%');
  assert.equal(scoreTone(80),'success');
  assert.equal(scoreTone(50),'warning');
  assert.equal(scoreTone(49.99),'danger');
  assert.equal(scoreTone(null),'neutral');
});
