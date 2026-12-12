// Optional automated checks using only Node's built-in modules and the project's JDK.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { detectCandidateName, detectJobDetails } from '../web/src/document-details.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const extension = process.platform === 'win32' ? '.exe' : '';
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java' + extension) : 'java';
const javac = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'javac' + extension) : 'javac';
const temp = mkdtempSync(join(tmpdir(), 'resume-mysql-test-'));
const classes = join(temp, 'out');
const cp = [classes, join(root, 'lib', '*')].join(delimiter);
const database = 'resume_test_' + randomUUID().replaceAll('-', '');
let databaseCreated = false;
let server;
let checks = 0;
function check(name, condition) {
  assert.ok(condition, name);
  console.log('PASS ' + (++checks) + ' ' + name);
}
async function start() {
  server = spawn(java, ['-cp', cp, 'WebMain', '0', join(root, 'web')], {
    cwd: temp, env: { ...process.env, RESUME_DB_NAME: database },
  });
  let output = '';
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { server.kill(); reject(new Error('Server startup timed out')); }, 15000);
    server.stdout.on('data', bytes => {
      output += bytes;
      const address = output.match(/Open (http:\/\/127\.0\.0\.1:\d+)/);
      if (address) { clearTimeout(timer); resolve(address[1]); }
    });
    server.stderr.on('data', bytes => process.stderr.write(bytes));
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => { clearTimeout(timer); reject(new Error('Server exited: ' + code)); });
  });
}
function databaseSetup(action) {
  const result = spawnSync(java, ['-cp', cp, 'DatabaseTestSetup', action, database],
    { cwd: temp, encoding: 'utf8', timeout: 15000 });
  assert.equal(result.status, 0, result.stderr || String(result.error));
}
async function stop() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const done = once(server, 'exit');
    server.kill();
    await done;
  }
}
try {
  assert.deepEqual(detectJobDetails('JOB DESCRIPTION\n\nFrontend Developer\nHarbor Dispatch / Product engineering / Full-time, remote\nThe role\nBuild tools.'), {
    title: 'Frontend Developer',
    company: 'Harbor Dispatch',
  });
  assert.deepEqual(detectJobDetails('Position: Product Owner\r\nEmployer: Example & Co.'), {
    title: 'Product Owner',
    company: 'Example & Co.',
  });
  assert.deepEqual(detectJobDetails('Data Analyst at Acme\nResponsibilities\nAnalyze data.'), {
    title: 'Data Analyst',
    company: 'Acme',
  });
  assert.deepEqual(detectJobDetails('Frontend Developer\nRemote\nRequired skills\nJavaScript'), {
    title: 'Frontend Developer',
    company: '',
  });
  assert.equal(detectCandidateName('RESUME\n\nRen\nFrontend Developer / Pune / ren@example.com\nProfile'), 'Ren');
  assert.equal(detectCandidateName('Candidate name: Élodie O’Neil\nSkills\nReact'), 'Élodie O’Neil');
  assert.equal(detectCandidateName('Frontend Developer\ncontact@example.com\nExperience\nAnother Person'), '');
  check('Upload details use document headers and keep uncertain fields empty', true);

  const compilation = spawnSync(javac, ['--release', '17', '-encoding', 'UTF-8',
    '-cp', join(root, 'lib', '*'), '-d', classes,
    ...readdirSync(join(root, 'src')).filter(n => n.endsWith('.java')).map(n => join(root, 'src', n)),
    join(root, 'tests', 'DatabaseTestSetup.java')],
    { encoding: 'utf8', timeout: 30000 });
  assert.equal(compilation.status, 0, compilation.stderr || String(compilation.error));
  check('Java compilation', true);
  databaseSetup('create');
  databaseCreated = true;
  check('MySQL JDBC connection and isolated database created', true);
  let base = await start();
  let cookie = '';
  async function api(path, form, raw) {
    const headers = { Cookie: cookie, 'X-Resume-Matcher': '1' };
    const signal = AbortSignal.timeout(15000);
    const response = await fetch(base + path, form === undefined ? { headers, signal }
      : { method: 'POST', headers, signal, body: raw ? form : new URLSearchParams(form) });
    const newCookie = response.headers.get('set-cookie');
    if (newCookie) cookie = newCookie.split(';')[0];
    const text = await response.text();
    return { status: response.status, text, data: response.headers.get('content-type')?.startsWith('application/json') ? JSON.parse(text) : null };
  }
  check('Application module served', (await api('/app.js')).status === 200);
  check('React runtime served', (await api('/react-runtime.js')).status === 200);
  check('Anonymous workspace rejected', (await api('/workspace')).status === 401);
  check('Anonymous job submission rejected', (await api('/jobs', { title: 'Unauthorized', company: 'Demo', description: 'Java' })).status === 401);
  check('Short password rejected', (await api('/register', { username: 'tester', password: 'short' })).status === 400);
  const credentials = { username: 'tester', password: 'LocalTest123!' };
  check('Registration works', (await api('/register', credentials)).data.username === 'tester');
  check('Duplicate registration rejected', (await api('/register', credentials)).status === 400);
  check('Empty workspace', (await api('/workspace')).data.jobs.length === 0);
  const noJob = await api('/match', { name: 'Sample Candidate', resume: 'Java', save: 'yes' });
  check('Comparison without jobs explains how to proceed', noJob.status === 400
    && noJob.text === 'Add a job before comparing your resume.');
  check('Blocked comparison creates no resume or history', (await api('/workspace')).data.resumes.length === 0
    && (await api('/history')).data.length === 0);
  check('Empty job rejected', (await api('/jobs', { title: '', company: 'Demo', description: 'Java' })).status === 400);
  check('Overlong job title rejected', (await api('/jobs', { title: 'x'.repeat(121), company: 'Demo', description: 'Java' })).status === 400);
  check('Malformed form rejected', (await api('/jobs', 'title=%GG&company=Demo&description=Java', true)).status === 400);
  check('Duplicate form fields rejected', (await api('/jobs', 'title=One&title=Two&company=Demo&description=Java', true)).status === 400);
  for (const [title, description] of [['Java Developer', 'Java SQL Git'], ['Web Developer', 'React JavaScript'], ['Unlisted skills', 'astronomy']]) {
    assert.equal((await api('/jobs', { title, company: 'Demo Company', description })).status, 200);
  }
  check('Jobs returned from backend', (await api('/workspace')).data.jobs.length === 3);
  check('Missing resume rejected', (await api('/match', { name: 'Test', resume: '' })).status === 400);
  check('Invalid save option rejected', (await api('/match', { name: 'Test', resume: 'Java', save: 'invalid' })).status === 400);
  const result = (await api('/match', { name: 'Sample Candidate', resume: 'Java Git', save: 'yes' })).data;
  check('Score calculation', result.matches[0].score === '66.67%');
  check('Missing skills', result.matches[0].missing.join(',') === 'SQL');
  check('Rank and Java word boundaries', result.matches[1].score === '0.00%');
  check('No recognized skills gives N/A last', result.matches[2].score === 'N/A');
  check('Suggestions cover partial, low and unavailable scores', result.matches[0].recommendation.startsWith('Consider applying')
    && result.matches[1].recommendation.startsWith('Address the missing skills')
    && result.matches[2].recommendation.startsWith('Review the job requirements manually'));
  check('Downloadable reports include the same suggestion', result.matches.every(match =>
    match.report.includes('Application Suggestion: ' + match.recommendation)));
  check('Resume available for reuse', (await api('/workspace')).data.resumes.length === 1);
  const reused = (await api('/match', { saved: String(result.resumeId), job: '1' })).data;
  check('Saved resume comparison', reused.matches[0].score === '66.67%');
  const history = (await api('/history')).data;
  check('Every comparison adds history', history.length === 4);
  check('History newest first and Indian time', history[0].startsWith('#4 | ') && history[0].includes(' IST |'));
  check('History preserves N/A and empty skill sets', history.some(row =>
    row.includes('N/A') && row.includes('Matched: (none) | Missing: (none)')));
  check('Invalid job rejected', (await api('/match', { saved: '1', job: '999' })).status === 400);
  check('Invalid saved resume rejected', (await api('/match', { saved: '999' })).status === 400);
  check('Noncanonical and negative IDs rejected', (await api('/match', { saved: '01', job: '1' })).status === 400
    && (await api('/match', { saved: '1', job: '-1' })).status === 400);
  for (let i = 0; i < 2; i++) assert.equal((await api('/report', { saved: '1', job: '1' })).status, 200);
  const reportFiles = readdirSync(join(temp, 'reports'));
  check('Reports append to same resume file', reportFiles.length === 1 && readFileSync(join(temp, 'reports', reportFiles[0]), 'utf8').split('Candidate Name:').length === 3);
  check('Unsaved resume report', (await api('/report', { saved: '0', report: result.matches[0].report })).status === 200);
  for (const format of ['pdf', 'docx']) {
    const response = await api('/extract?' + format, readFileSync(join(root, 'tests', 'fixtures', 'sample.' + format)), true);
    check(format.toUpperCase() + ' text extraction', response.status === 200 && response.text.trim().length > 0);
    const title = format.toUpperCase() + ' imported job';
    const description = response.text.trim() + '\nRequired skill: Python';
    const saved = await api('/jobs', { title, company: 'Demo', description });
    const jobs = (await api('/workspace')).data.jobs;
    check(title + ' saved after editing', saved.status === 200 && jobs.some(job => job.title === title));
  }
  check('Invalid upload rejected', (await api('/extract?pdf', Buffer.from('not a pdf'), true)).status === 422);
  check('Empty upload rejected', (await api('/extract?docx', Buffer.alloc(0), true)).status === 422);
  await api('/logout', {});
  check('Logout protects history', (await api('/history')).status === 401);
  check('Wrong password rejected', (await api('/login', { ...credentials, password: 'WrongPass123' })).status === 401);
  check('Login works during same backend run', (await api('/login', credentials)).status === 200);
  await stop();
  base = await start();
  check('Old session rejected after restart', (await api('/workspace')).status === 401);
  check('Accounts persist after restart', (await api('/login', credentials)).status === 200);
  const persisted = (await api('/workspace')).data;
  check('Jobs, resumes and history persist after restart', persisted.jobs.length === 5 &&
    persisted.resumes.length === 1 && (await api('/history')).data.length === 4);
  check('Persisted resume can be matched again', (await api('/match', {
    saved: String(result.resumeId), job: '1',
  })).data.matches[0].score === '66.67%');
  await api('/jobs', { title: 'New Job', company: 'New Company', description: 'Python' });
  const newJob = (await api('/workspace')).data.jobs.find(job => job.title === 'New Job');
  const newResult = (await api('/match', { name: 'Another Candidate', resume: 'Python', save: 'yes', job: String(newJob.id) })).data;
  const strong = newResult.matches[0];
  check('Strong match suggests applying', strong.score === '100.00%' && strong.recommendation.startsWith('Apply.'));
  check('MySQL generates a new resume ID after restart', newResult.resumeId > result.resumeId);
  await api('/report', { saved: String(newResult.resumeId), job: String(newJob.id) });
  check('Saved reports include the recommendation', readdirSync(join(temp, 'reports')).some(file =>
    readFileSync(join(temp, 'reports', file), 'utf8').includes('Application Suggestion: ' + strong.recommendation)));
  check('Report files remain separate after restart', readdirSync(join(temp, 'reports')).length === 3);
  console.log('All ' + checks + ' checks passed. Test data used an isolated MySQL schema.');
} finally {
  await stop();
  try {
    if (databaseCreated) databaseSetup('drop');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
