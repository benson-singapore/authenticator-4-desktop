'use client';

import React, { useState } from 'react';
import { writeText } from '@tauri-apps/api/clipboard';
import { save } from '@tauri-apps/api/dialog';
import { writeBinaryFile } from '@tauri-apps/api/fs';
import { Copy, Download } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TauriClient } from '@/lib/tauri-client';
import { accountsInGroup } from '@/store/accountStore';
import { Account } from '@/types';

export type ExportMode =
  | { kind: 'totp'; accountId: string }
  | { kind: 'backup'; group: string; accountIds?: string[] };

interface ExportModalProps {
  onClose: () => void;
  accounts: Account[];
  mode: ExportMode;
}

type ExportResult =
  | { qr_code_data: string; secret: string }
  | { qr_code_data: string | null; encrypted_data: string; accountCount: number };

async function saveQrImage(dataUrl: string) {
  const path = await save({
    defaultPath: 'totp-qr.png',
    filters: [{ name: 'PNG 图片', extensions: ['png'] }],
  });
  if (!path) return false;

  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法生成 PNG 图片');

  context.drawImage(image, 0, 0);
  const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!png) throw new Error('无法生成 PNG 图片');

  await writeBinaryFile(path, await png.arrayBuffer());
  return true;
}

export const ExportModal: React.FC<ExportModalProps> = ({ onClose, accounts, mode }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);

  const isTotp = mode.kind === 'totp';
  const candidates = mode.kind === 'totp'
    ? accounts.filter(account => account.id === mode.accountId)
    : accountsInGroup(accounts, mode.group);
  const [selectedIds, setSelectedIds] = useState(() => new Set(
    candidates.filter(account => mode.kind === 'totp' || !mode.accountIds || mode.accountIds.includes(account.id))
      .map(account => account.id)
  ));
  const selected = candidates.filter(account => selectedIds.has(account.id));
  const allSelected = candidates.length > 0 && selected.length === candidates.length;
  const account = candidates[0];
  const secret = result && 'secret' in result ? result.secret : null;

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (isBusy || !password || selected.length === 0) return;

    setIsBusy(true);
    try {
      if (mode.kind === 'totp') {
        setResult(await TauriClient.exportAccountTotp(mode.accountId, password));
      } else if (await TauriClient.verifyMasterPassword(password)) {
        const backup = await TauriClient.exportAccounts(selected.map(account => account.id));
        setResult({ ...backup, accountCount: selected.length });
      } else {
        setError('主密码错误');
      }
    } catch (err) {
      setError(`导出失败：${err}`);
    } finally {
      setPassword('');
      setIsBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!secret) return;
    setError('');
    setFeedback('');
    try {
      await writeText(secret);
      setFeedback('密钥已复制');
    } catch {
      setError('复制失败，可选中密钥手动复制');
    }
  };

  const handleSave = async () => {
    if (!result) return;
    setError('');
    setFeedback('');
    setIsBusy(true);
    try {
      if ('secret' in result) {
        if (await saveQrImage(result.qr_code_data)) setFeedback('二维码已保存');
      } else {
        const saved = await TauriClient.saveExportToFile(result);
        alert(`已保存到：${saved.path}`);
        onClose();
      }
    } catch (err) {
      setError(`保存失败：${err}`);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !isBusy) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[600px]" closeDisabled={isBusy}>
        <DialogHeader>
          <DialogTitle>{isTotp ? '导出 TOTP 账户' : '导出账户备份'}</DialogTitle>
          <DialogDescription className="break-words">
            {mode.kind === 'totp'
              ? [account?.name, account?.issuer].filter(Boolean).join(' · ')
              : `${mode.group} · 已选 ${result && 'accountCount' in result ? result.accountCount : selected.length} 个账户`}
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          <form onSubmit={handleExport} className="space-y-4">
            {!isTotp && (
              <fieldset className="min-w-0 space-y-2">
                <legend className="text-sm font-medium">选择要导出的账户</legend>
                {candidates.length > 0 ? (
                  <>
                    <Button type="button" size="sm" variant="outline" disabled={isBusy}
                      onClick={() => setSelectedIds(new Set(allSelected ? [] : candidates.map(account => account.id)))}
                    >
                      {allSelected ? '取消全选' : '全选'}
                    </Button>
                    <ScrollArea className="h-40 rounded-md border">
                      <ul className="space-y-1 p-2">
                        {candidates.map(account => (
                          <li key={account.id}>
                            <Label className="flex cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-muted">
                              <Checkbox
                                className="mt-0.5"
                                checked={selectedIds.has(account.id)}
                                disabled={isBusy}
                                onCheckedChange={checked => setSelectedIds(previous => {
                                  const next = new Set(previous);
                                  if (checked === true) next.add(account.id);
                                  else next.delete(account.id);
                                  return next;
                                })}
                              />
                              <span className="min-w-0 break-words">
                                {account.name}
                                <span className="ml-2 text-muted-foreground">
                                  {[account.issuer, mode.group === '全部账户' ? account.group : null].filter(Boolean).join(' · ')}
                                </span>
                              </span>
                            </Label>
                          </li>
                        ))}
                      </ul>
                    </ScrollArea>
                  </>
                ) : <p className="text-sm text-muted-foreground">当前分组没有可导出的账户</p>}
              </fieldset>
            )}
            <div className="space-y-2">
              <Label htmlFor="export-password">
                {isTotp ? '验证主密码后显示二维码和密钥' : '确认主密码'}
              </Label>
              <Input
                id="export-password"
                type="password"
                value={password}
                onChange={e => { setPassword(e.target.value); setError(''); }}
                placeholder="输入主密码"
                autoFocus={isTotp}
                disabled={isBusy}
                required
              />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isBusy}>取消</Button>
              <Button type="submit" disabled={isBusy || selected.length === 0}>
                {isBusy ? '导出中…' : '导出'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {result.qr_code_data ? <div className="flex flex-col items-center gap-3">
              <div className="rounded-lg border bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element -- Local data URI generated by Tauri. */}
                <img src={result.qr_code_data} alt={isTotp ? 'TOTP 二维码' : '备份二维码'} className="h-60 w-60 max-w-full object-contain" />
              </div>
              <p className="text-center text-sm text-muted-foreground">
                {isTotp ? '在验证器 App 中选择添加账户，然后扫描二维码' : '在本应用中扫描二维码以导入账户备份'}
              </p>
            </div> : <p className="text-sm text-muted-foreground">备份超出单张二维码容量，请保存为文件。</p>}

            {secret ? (
              <div className="space-y-2">
                <Label htmlFor="totp-export-secret">Base32 密钥</Label>
                <div className="flex gap-2">
                  <Input id="totp-export-secret" readOnly value={secret} className="min-w-0 font-mono" />
                  <Button variant="outline" onClick={handleCopy}>
                    <Copy className="mr-2 h-4 w-4" />
                    复制密钥
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">拿到二维码或密钥的人都能生成验证码，请仅分享给信任的人。</p>
              </div>
            ) : (
              <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">备份包含加密的账户密钥，供本应用导入。</p>
            )}

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {feedback && <p role="status" className="text-sm text-muted-foreground">{feedback}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={handleSave} disabled={isBusy}>
                <Download className="mr-2 h-4 w-4" />
                {isTotp ? '保存二维码图片' : '保存为文件'}
              </Button>
              <Button onClick={onClose} disabled={isBusy}>完成</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
