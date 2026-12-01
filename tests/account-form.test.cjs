// Compile the pure TypeScript helper in memory; no application data or desktop runtime.
const fs = require('node:fs');
const ts = require('typescript');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const source = fs.readFileSync(require.resolve('../src/lib/account-form.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
const helper = { exports: {} };
new Function('exports', compiled.outputText)(helper.exports);
const { normalizeSecret, validateSecret, parseOTP } = helper.exports;
const secret = 'JBSWY3DPEHPK3PXP'; // Public synthetic fixture, never a real account.

test('normalizes pasted whitespace, casing and padding', () => {
  assert.equal(normalizeSecret(' jbsw y3dp\nehpk3pxp==== '), secret);
  assert.equal(validateSecret(secret.toLowerCase()), null);
  for (const value of ['', '12345', 'A', 'ABC', '!!!!!!']) assert.ok(validateSecret(value));
});
test('decodes labels without dropping colons and falls back to issuer label', () => {
  const result = parseOTP('otpauth://totp/Example%3Atest%3Aaccount?secret=' + secret);
  assert.equal(result.name, 'test:account');
  assert.equal(result.issuer, 'Example');
});
test('rejects unsupported OTP configurations instead of silently generating wrong codes', () => {
  for (const suffix of ['&algorithm=SHA256', '&digits=8', '&period=60']) {
    assert.throws(() => parseOTP('otpauth://totp/Test?secret=' + secret + suffix), /仅支持/);
  }
  assert.throws(() => parseOTP('otpauth://hotp/Test?secret=' + secret), /TOTP/);
  assert.throws(() => parseOTP('https://example.invalid'), /TOTP/);
  assert.throws(() => parseOTP('otpauth://totp/Test?secret=invalid!'), /Base32/);
});

function varint(value) {
  const bytes = [];
  do { const byte = value & 127; value = Math.floor(value / 128); bytes.push(byte | (value ? 128 : 0)); } while (value);
  return bytes;
}
function field(key, value) {
  const bytes = Buffer.from(value);
  return Buffer.from([key * 8 + 2, ...varint(bytes.length), ...bytes]);
}
test('migration handles multi-byte lengths, Unicode labels and multi-account notice', () => {
  const name = '隔离测试'.repeat(30);
  const entry = Buffer.concat([field(1, Buffer.from('Hello!')), field(2, name), field(3, '测试发行方'), Buffer.from([32, 1, 40, 1, 48, 2])]);
  const payload = Buffer.concat([field(1, entry), field(1, entry)]).toString('base64');
  const result = parseOTP('otpauth-migration://offline?data=' + encodeURIComponent(payload));
  assert.equal(result.name, name);
  assert.equal(result.issuer, '测试发行方');
  assert.match(result.notice, /2 个账户/);
  assert.equal(validateSecret(result.secret), null);
});
test('migration rejects malformed or unsupported payloads', () => {
  assert.throws(() => parseOTP('otpauth-migration://offline?data=bad'), /无法解析/);
  const entry = Buffer.concat([field(1, Buffer.from('Hello!')), Buffer.from([32, 2, 48, 2])]);
  assert.throws(() => parseOTP('otpauth-migration://offline?data=' + encodeURIComponent(field(1, entry).toString('base64'))), /仅支持/);
});

test('file export sends the same encoded string that file import consumes', async () => {
  const source = fs.readFileSync(require.resolve('../src/lib/tauri-client.ts'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  const exports = {};
  let invocation;
  new Function('exports', 'require', compiled.outputText)(exports, () => ({
    invoke: async (command, args) => { invocation = { command, args }; return { path: '/isolated/fixture.txt' }; },
  }));
  await exports.TauriClient.saveExportToFile({ encrypted_data: 'synthetic-base64-payload', qr_code_data: 'synthetic-preview' });
  assert.deepEqual(invocation, { command: 'save_export_to_file', args: { exportData: 'synthetic-base64-payload' } });
});
