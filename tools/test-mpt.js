// Phase 5 media self-test: the MoneyPrinterTurbo render command and runner.
//
// No render, no network. It only checks the command this repo would build.
//
// Usage: node tools/test-mpt.js

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const mpt = require('./mpt');

const ROOT = path.join(__dirname, '..');
const FIXTURE = path.join(ROOT, 'data', 'store', 'fixtures', 'youtube-short-example.json');
const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}\n     ${error.message}`);
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test('MPT command uses our script verbatim', () => {
  const { cmd, args } = mpt.buildCommand(clone(fixture));
  assert.strictEqual(cmd, 'mpt');
  const scriptIndex = args.indexOf('--video-script');
  assert.ok(scriptIndex > -1);
  assert.strictEqual(args[scriptIndex + 1], fixture.body);
  assert.ok(args.includes('9:16'));
  assert.ok(args.some((value) => value.startsWith('--video-terms')));
  assert.ok(!args.some((value) => /upload|publish/i.test(value)));
});

test('MPT command refuses an empty script', () => {
  assert.throws(
    () => mpt.buildCommand({ ...clone(fixture), body: '   ' }),
    /no script to render/,
  );
});

test('MPT render environment strips publishing credentials', () => {
  const env = mpt.renderEnv({
    PATH: 'x',
    UPLOAD_POST_API_KEY: 'secret',
    upload_post_enabled: 'true',
    POSTIZ_API_KEY: 'secret',
    POSTIZ_INTEGRATION_ID: 'id',
  });
  assert.strictEqual(env.PATH, 'x');
  assert.ok(!Object.keys(env).some((key) => /upload_post|postiz_/i.test(key)));
});

test('MPT plan reports word count and no auto-publish', () => {
  const plan = mpt.plan(clone(fixture));
  assert.strictEqual(plan.autoPublish, false);
  assert.strictEqual(plan.script_words, fixture.body.trim().split(/\s+/).length);
});

test('MPT runner prefers MPT_PYTHON and finds cli.py inside MPT_DIR', () => {
  const runner = mpt.resolveRunner({
    MPT_PYTHON: 'C:/py/python.exe',
    MPT_DIR: 'C:/mpt/MoneyPrinterTurbo',
  });
  assert.strictEqual(runner.ok, true);
  assert.strictEqual(runner.source, 'MPT_PYTHON');
  assert.strictEqual(runner.cmd, 'C:/py/python.exe');
  assert.strictEqual(runner.prefixArgs.length, 1);
  assert.ok(/cli\.py$/.test(runner.prefixArgs[0]));
  assert.strictEqual(runner.cwd, 'C:/mpt/MoneyPrinterTurbo');
});

test('MPT runner honours an explicit MPT_CLI over MPT_DIR', () => {
  const runner = mpt.resolveRunner({
    MPT_PYTHON: 'C:/py/python.exe',
    MPT_DIR: 'C:/mpt',
    MPT_CLI: 'C:/elsewhere/cli.py',
  });
  assert.deepStrictEqual(runner.prefixArgs, ['C:/elsewhere/cli.py']);
});

test('MPT runner drops the `cli` subcommand when running cli.py directly', () => {
  const { args } = mpt.buildCommand(clone(fixture));
  const script = mpt.resolveRunner({ MPT_PYTHON: 'C:/py/python.exe', MPT_DIR: 'C:/mpt' });
  const command = mpt.resolveRunner({ MPT_BIN: 'C:/bin/mpt.exe' });

  assert.strictEqual(args[0], 'cli');
  assert.deepStrictEqual(mpt.runnerArgs(script, args)[0], 'C:/mpt/cli.py'.replace(/\//g, path.sep));
  assert.ok(!mpt.runnerArgs(script, args).includes('cli'));
  assert.strictEqual(mpt.runnerArgs(command, args)[0], 'cli');
});

test('MPT render refuses to spawn a .cmd wrapper (EINVAL on Windows)', () => {
  assert.throws(
    () => mpt.render(clone(fixture), {}, { env: { MPT_BIN: 'C:/bin/mpt.cmd' }, stdio: 'ignore' }),
    /cannot spawn \.cmd/,
  );
});

console.log(`\n${passed}/${passed + failed} tests passed`);
if (failed > 0) process.exitCode = 1;
