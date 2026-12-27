const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const assert = require('node:assert/strict');
const { test } = require('node:test');

// Logic-level component tests: native UI/IPC are stubbed; no desktop data is opened.
const root = path.resolve(__dirname, '..');
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
    });
    module._compile(result.outputText, filename);
  };
}
const client = {};
const ui = new Map();
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === '@/lib/tauri-client') return { TauriClient: client };
  if (request.startsWith('@/components/ui/')) {
    return new Proxy({}, { get: (_, key) => {
      if (key === '__esModule') return true;
      if (!ui.has(key)) ui.set(key, React.forwardRef(({ children, ...props }, ref) => React.createElement(String(key), { ...props, ref }, children)));
      return ui.get(key);
    } });
  }
  if (request.startsWith('@/')) request = path.join(root, 'src', request.slice(2));
  return originalLoad.call(this, request, parent, isMain);
};
const { AddAccountModal } = require('../src/components/accounts/AddAccountModal.tsx');
const { EditAccountModal } = require('../src/components/accounts/EditAccountModal.tsx');
const { ExportModal } = require('../src/components/modals/ExportModal.tsx');
const { AccountDetailsFields } = require('../src/components/accounts/AccountDetailsFields.tsx');
const account = { id: 'fixture', name: 'Test', issuer: 'Fixture', group: '工作', code: '123456', remaining_seconds: 30, sort_order: 0, created_at: '' };
const submit = view => view.root.findByType('form').props.onSubmit({ preventDefault() {} });
const details = view => view.root.findByType(AccountDetailsFields);
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('backup export defaults to the current group and submits only checked accounts', async () => {
  const accounts = [
    account,
    { ...account, id: 'same-group', name: 'Work fixture' },
    { ...account, id: 'outside-group', group: '个人', name: 'Personal fixture' },
  ];
  const props = { accounts, mode: { kind: 'backup', group: '工作' }, onClose() {} };
  const calls = [];
  client.verifyMasterPassword = async () => true;
  client.exportAccounts = async ids => {
    calls.push(ids);
    return { qr_code_data: null, encrypted_data: 'fixture-backup' };
  };
  const view = create(React.createElement(ExportModal, props));
  const boxes = () => view.root.findAllByType('Checkbox');
  const button = label => view.root.find(node => node.type === 'Button' && node.props.children === label);

  assert.deepEqual(boxes().map(box => box.props.checked), [true, true]);
  act(() => button('取消全选').props.onClick());
  assert.equal(button('导出').props.disabled, true);
  act(() => button('全选').props.onClick());
  act(() => boxes()[0].props.onCheckedChange(false));
  act(() => view.root.findByType('Input').props.onChange({ target: { value: 'fixture-password' } }));
  await act(async () => { await submit(view); });
  assert.deepEqual(calls, [['same-group']]);
  assert.equal(view.root.findAllByType('img').length, 0);
  assert.ok(view.root.find(node => node.type === 'Button' && node.children.includes('保存为文件')));
  view.unmount();

  const batch = create(React.createElement(ExportModal, {
    ...props, mode: { ...props.mode, accountIds: ['same-group', 'outside-group'] },
  }));
  assert.deepEqual(batch.root.findAllByType('Checkbox').map(box => box.props.checked), [false, true]);
  batch.unmount();
});

test('add defaults to selected group, trims inputs, prevents duplicate saves and blocks closing', async () => {
  let view, first, second, saved, closed = 0, calls = 0;
  const pending = deferred();
  client.createAccount = request => { calls++; saved = request; return pending.promise; };
  const props = { isOpen: true, groups: ['默认', '工作'], selectedGroup: '工作', onClose: () => closed++, onSuccess: () => {} };
  await act(async () => { view = create(React.createElement(AddAccountModal, props)); });
  assert.equal(details(view).props.value.group, '工作');
  await act(async () => {
    details(view).props.onChange({ name: ' New fixture ', issuer: ' Test ' });
    view.root.find(node => node.type === 'Input' && node.props.id === 'add-secret').props.onChange({ target: { value: ' jbsw y3dp ehpk3pxp ' } });
  });
  await act(async () => { first = submit(view); second = submit(view); });
  assert.equal(calls, 1);
  assert.equal(saved.name, 'New fixture');
  assert.equal(saved.secret, 'JBSWY3DPEHPK3PXP');
  assert.equal(saved.issuer, 'Test');
  await act(async () => { view.root.findByType('Dialog').props.onOpenChange(false); });
  assert.equal(closed, 0);
  await act(async () => { pending.resolve(account); await first; await second; });
  assert.equal(closed, 1);
  view.unmount();
});

test('failed add retains input; cancel/reopen resets secret and draft', async () => {
  let view;
  client.createAccount = async () => { throw new Error('fixture failure'); };
  const props = { isOpen: true, groups: ['默认'], onClose: () => {}, onSuccess: () => assert.fail('must not report success') };
  await act(async () => { view = create(React.createElement(AddAccountModal, props)); });
  await act(async () => {
    details(view).props.onChange({ name: 'Unsaved fixture' });
    view.root.find(node => node.type === 'Input' && node.props.id === 'add-secret').props.onChange({ target: { value: 'JBSWY3DPEHPK3PXP' } });
  });
  await act(async () => { await submit(view); });
  assert.equal(details(view).props.value.name, 'Unsaved fixture');
  assert.match(view.root.findByProps({ role: 'alert' }).children.join(''), /添加失败/);
  await act(async () => { view.update(React.createElement(AddAccountModal, { ...props, isOpen: false })); });
  await act(async () => { view.update(React.createElement(AddAccountModal, props)); });
  assert.equal(details(view).props.value.name, '');
  assert.equal(view.root.find(node => node.type === 'Input' && node.props.id === 'add-secret').props.value, '');
  view.unmount();
});

test('edit draft survives polling, clears issuer, blocks double submit and resets on reopening', async () => {
  let view, request, calls = 0, first;
  const pending = deferred();
  client.updateAccount = (...args) => { calls++; request = args; return pending.promise; };
  const props = { isOpen: true, account, groups: ['默认', '工作'], onClose: () => {}, onSuccess: () => {} };
  await act(async () => { view = create(React.createElement(EditAccountModal, props)); });
  await act(async () => { details(view).props.onChange({ name: 'Edited', issuer: '' }); });
  await act(async () => { view.update(React.createElement(EditAccountModal, { ...props, account: { ...account, code: '654321' } })); });
  assert.equal(details(view).props.value.name, 'Edited');
  await act(async () => { first = submit(view); submit(view); });
  assert.equal(calls, 1);
  assert.equal(request[3], '');
  await act(async () => { pending.resolve({ ...account, name: 'Edited', issuer: '' }); await first; });
  await act(async () => { view.update(React.createElement(EditAccountModal, { ...props, isOpen: false })); });
  await act(async () => { view.update(React.createElement(EditAccountModal, props)); });
  assert.equal(details(view).props.value.name, 'Test');
  view.unmount();
});

test('whitespace names and invalid secrets never reach IPC', async () => {
  let view, calls = 0;
  client.createAccount = async () => { calls++; return account; };
  await act(async () => { view = create(React.createElement(AddAccountModal, {
    isOpen: true, groups: ['默认'], onClose: () => {}, onSuccess: () => {},
  })); });
  await act(async () => { details(view).props.onChange({ name: '   ' }); });
  await act(async () => { await submit(view); });
  assert.match(view.root.findByProps({ role: 'alert' }).children.join(''), /账户名称/);
  await act(async () => {
    details(view).props.onChange({ name: 'Fixture' });
    view.root.find(node => node.type === 'Input' && node.props.id === 'add-secret').props.onChange({ target: { value: 'invalid!' } });
  });
  await act(async () => { await submit(view); });
  assert.match(view.root.findByProps({ role: 'alert' }).children.join(''), /Base32/);
  assert.equal(calls, 0);
  view.unmount();
});

test('cancelled image recognition cannot fill a newly opened form', async () => {
  const previousImage = global.Image;
  const previousCreate = URL.createObjectURL;
  const previousRevoke = URL.revokeObjectURL;
  let image, view, reading, revoked = 0;
  global.Image = class { constructor() { image = this; } };
  URL.createObjectURL = () => 'blob:isolated-fixture';
  URL.revokeObjectURL = () => revoked++;
  const props = { isOpen: true, groups: ['默认'], onClose: () => {}, onSuccess: () => {} };
  try {
    await act(async () => { view = create(React.createElement(AddAccountModal, props)); });
    await act(async () => {
      reading = view.root.find(node => node.type === 'Input' && node.props.id === 'qr-upload').props.onChange({
        target: { files: [{ type: 'image/png', size: 10 }], value: 'fixture.png' },
      });
    });
    await act(async () => { view.root.findByType('Dialog').props.onOpenChange(false); });
    await act(async () => { view.update(React.createElement(AddAccountModal, { ...props, isOpen: false })); });
    await act(async () => { view.update(React.createElement(AddAccountModal, props)); });
    await act(async () => { image.onload(); await reading; });
    assert.equal(details(view).props.value.name, '');
    assert.equal(revoked, 1);
  } finally {
    view?.unmount();
    global.Image = previousImage;
    URL.createObjectURL = previousCreate;
    URL.revokeObjectURL = previousRevoke;
  }
});
