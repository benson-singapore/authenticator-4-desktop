'use client';
import React, { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AccountDetails, AccountDetailsFields } from './AccountDetailsFields';
import { TauriClient } from '@/lib/tauri-client';
import { Account } from '@/types';

interface EditAccountModalProps {
  isOpen: boolean; onClose: () => void; onSuccess: (account: Account) => void;
  account: Account | null; groups: string[];
}
export function EditAccountModal({ isOpen, onClose, onSuccess, account, groups }: EditAccountModalProps) {
  const [formData, setFormData] = useState<AccountDetails>({ name: '', issuer: '', group: '默认', colorTag: '#3B82F6' });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  useEffect(() => {
    if (account && isOpen) {
      setFormData({ name: account.name, issuer: account.issuer || '', group: account.group || '默认', colorTag: account.color_tag || '#3B82F6' });
      setError('');
    }
    // A timer refresh of the same account must not overwrite a draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, isOpen]);
  const close = () => { if (!saving.current) onClose(); };
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!account || saving.current) return;
    if (!formData.name.trim()) { setError('请输入账户名称'); return; }
    saving.current = true;
    setIsLoading(true); setError('');
    try {
      const updated = await TauriClient.updateAccount(account.id, formData.name.trim(), formData.group,
        formData.issuer.trim(), formData.colorTag);
      onSuccess(updated);
      onClose();
    } catch {
      setError('保存失败，请重试；已填写的信息会保留。');
    } finally { saving.current = false; setIsLoading(false); }
  };
  if (!account) return null;
  return <Dialog open={isOpen} onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="sm:max-w-[425px] max-h-[90vh] flex flex-col" closeDisabled={isLoading}>
      <DialogHeader>
        <DialogTitle>编辑账户</DialogTitle>
        <DialogDescription>修改账户资料，验证码会自动刷新。密钥无法在这里修改。</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-col gap-4" aria-busy={isLoading}>
        <fieldset disabled={isLoading} className="flex min-h-0 flex-col gap-4 overflow-y-auto px-1">
          <AccountDetailsFields id="edit" value={formData} onChange={patch => setFormData(prev => ({ ...prev, ...patch }))} groups={groups} />
        </fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={isLoading} onClick={close}>取消</Button>
          <Button type="submit" disabled={isLoading}>{isLoading ? '保存中…' : '保存修改'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
