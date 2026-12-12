import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'resume-unit-'));
const ext = process.platform === 'win32' ? '.exe' : '';
const jdk = command => process.env.JAVA_HOME
  ? join(process.env.JAVA_HOME, 'bin', command + ext) : command;
const libs = join(root, 'lib', '*');
const classes = join(temp, 'classes');

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', timeout: 60000 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' failed (exit ' + result.status + ')');
}

try {
  const sources = readdirSync(join(root, 'src')).filter(name => name.endsWith('.java'))
    .map(name => join(root, 'src', name));
  run(jdk('javac'), ['--release', '17', '-encoding', 'UTF-8', '-cp', libs, '-d', classes,
    ...sources, join(root, 'tests', 'CoreTests.java')]);
  run(jdk('java'), ['-cp', [classes, libs].join(delimiter), 'CoreTests', join(root, 'tests', 'fixtures')], temp);
  run(process.execPath, ['--test', 'tests/document-details.test.mjs', 'tests/analytics.test.mjs']);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
