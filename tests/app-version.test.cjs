const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const source = fs.readFileSync(require.resolve('../src/components/layout/AppVersion.tsx'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } });
let ipc;
const component = { exports: {} };
new Function('require', 'exports', compiled.outputText)(name => name === 'react' ? React : { invoke: (...args) => ipc(...args) }, component.exports);
const { AppVersion } = component.exports;

test('shows native package version immediately while release check is pending', async () => {
  ipc = name => name === 'get_app_version' ? Promise.resolve('2.3.4') : new Promise(() => {});
  let view;
  await act(async () => { view = create(React.createElement(AppVersion)); });
  assert.match(JSON.stringify(view.toJSON()), /v.*2.3.4/);
  assert.equal(view.root.findByType('button').props.disabled, true);
  view.unmount();
});

test('new release has accessible indicator and opens backend-validated download page without arguments', async () => {
  const calls = [];
  ipc = (...args) => { calls.push(args); return Promise.resolve(args[0] === 'get_app_version' ? '0.1.0' : { tag: 'v0.2.0' }); };
  let view;
  await act(async () => { view = create(React.createElement(AppVersion)); });
  const button = view.root.findByType('button');
  assert.equal(button.props.disabled, false);
  assert.match(button.props['aria-label'], /发现新版本 v0.2.0/);
  assert.ok(view.root.findAll(node => node.props['aria-hidden'] === 'true').length);
  await act(async () => { button.props.onClick(); });
  assert.deepEqual(calls.at(-1), ['open_release_update']);
  view.unmount();
});

test('equal, older and offline results preserve version without red dot; browser failures are accessible', async () => {
  for (const offline of [false, true]) {
    ipc = name => name === 'get_app_version' ? Promise.resolve('0.1.0') : offline ? Promise.reject(new Error('offline')) : Promise.resolve({ tag: null });
    let view;
    await act(async () => { view = create(React.createElement(AppVersion)); });
    assert.equal(view.root.findByType('button').props.disabled, true);
    assert.equal(view.root.findAll(node => node.props['aria-hidden'] === 'true').length, 0);
    view.unmount();
  }
  ipc = name => name === 'get_app_version' ? Promise.resolve('0.1.0') : name === 'get_release_update' ? Promise.resolve({ tag: 'v1.0.0' }) : Promise.reject(new Error('open failed'));
  let view;
  await act(async () => { view = create(React.createElement(AppVersion)); });
  await act(async () => { view.root.findByType('button').props.onClick(); });
  assert.match(view.root.findByProps({ role: 'alert' }).children.join(''), /无法打开/);
  view.unmount();
});
