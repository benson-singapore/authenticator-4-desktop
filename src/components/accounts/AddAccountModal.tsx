'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AccountDetailsFields } from './AccountDetailsFields';
import { normalizeSecret, parseOTP, validateSecret } from '@/lib/account-form';
import { TauriClient } from '@/lib/tauri-client';
import { Account } from '@/types';
import jsQR from 'jsqr';

interface AddAccountModalProps {
  isOpen: boolean; onClose: () => void; onSuccess: (account: Account) => void;
  groups: string[]; selectedGroup?: string;
}
export function AddAccountModal({ isOpen, onClose, onSuccess, groups, selectedGroup }: AddAccountModalProps) {
  const initialGroup = selectedGroup && selectedGroup !== '全部账户' ? selectedGroup : groups[0] || '默认';
  const [formData, setFormData] = useState({ name: '', issuer: '', secret: '', group: initialGroup, colorTag: '#3B82F6' });
  const [activeTab, setActiveTab] = useState('upload');
  const [isSaving, setIsSaving] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const saving = useRef(false);
  const readVersion = useRef(0);
  const nameInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    setFormData({ name: '', issuer: '', secret: '', group: initialGroup, colorTag: '#3B82F6' });
    setActiveTab('upload'); setError(''); setNotice(''); setShowSecret(false); setIsReading(false);
    const token = readVersion;
    return () => { token.current++; };
    // Initialize only on opening; group refresh must not erase input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  const close = () => {
    if (saving.current) return;
    readVersion.current++;
    setFormData(prev => ({ ...prev, secret: '' }));
    setIsReading(false);
    onClose();
  };
  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || saving.current) return;
    const version = ++readVersion.current;
    setError(''); setNotice('');
    if (!file.type.startsWith('image/')) { setError('请选择二维码图片'); return; }
    if (file.size > 10 * 1024 * 1024) { setError('请选择不超过 10 MB 的图片'); return; }
    setFormData(prev => ({ ...prev, secret: '' }));
    setIsReading(true);
    let imageUrl: string | undefined;
    try {
      imageUrl = URL.createObjectURL(file);
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('无法加载图片，请更换图片重试'));
        image.src = imageUrl!;
      });
      if (version !== readVersion.current) return;
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 2048 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('无法处理图片');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' });
      if (!code) throw new Error('未识别到二维码，请换用清晰图片或手动输入密钥');
      const parsed = parseOTP(code.data);
      setFormData(prev => ({ ...prev, name: parsed.name, issuer: parsed.issuer, secret: parsed.secret }));
      setNotice(parsed.notice || '二维码识别成功，请核对账户信息后添加。');
      setActiveTab('manual');
      requestAnimationFrame(() => nameInput.current?.focus());
    } catch (cause) {
      if (version === readVersion.current) setError(cause instanceof Error ? cause.message : '识别失败，请重试');
    } finally {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      if (version === readVersion.current) setIsReading(false);
    }
  };
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving.current || isReading) return;
    const validation = !formData.name.trim() ? '请输入账户名称' : validateSecret(formData.secret);
    if (validation) { setError(validation); return; }
    saving.current = true;
    setIsSaving(true); setError('');
    try {
      const account = await TauriClient.createAccount({
        name: formData.name.trim(), issuer: formData.issuer.trim() || undefined,
        secret: normalizeSecret(formData.secret), group: formData.group, color_tag: formData.colorTag,
      });
      onSuccess(account);
      setFormData(prev => ({ ...prev, secret: '' }));
      onClose();
    } catch {
      setError('添加失败，请检查密钥及应用状态后重试；已填写的信息会保留。');
    } finally { saving.current = false; setIsSaving(false); }
  };
  return <Dialog open={isOpen} onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="sm:max-w-[500px] max-h-[90vh] flex flex-col" closeDisabled={isSaving}>
      <DialogHeader>
        <DialogTitle>添加账户</DialogTitle>
        <DialogDescription>上传认证二维码，或手动输入 Base32 密钥。</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-col gap-4" aria-busy={isSaving || isReading}>
        <fieldset disabled={isSaving || isReading} className="flex min-h-0 flex-col gap-4 overflow-y-auto px-1">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="upload">上传二维码</TabsTrigger>
              <TabsTrigger value="manual">手动输入 / 核对</TabsTrigger>
            </TabsList>
            <TabsContent value="upload" className="flex flex-col gap-2 mt-4">
              <Label htmlFor="qr-upload">二维码图片</Label>
              <Input id="qr-upload" type="file" accept="image/*" onChange={handleImageUpload} />
              <p className="text-xs text-muted-foreground">支持不超过 10 MB 的图片。识别后核对信息，再点击添加账户。</p>
            </TabsContent>
            <TabsContent value="manual" className="flex flex-col gap-2 mt-4">
              <Label htmlFor="add-secret">密钥 *</Label>
              <div className="flex gap-2">
                <Input id="add-secret" type={showSecret ? 'text' : 'password'} value={formData.secret}
                  autoComplete="off" spellCheck={false} placeholder="输入 Base32 密钥" required
                  onChange={e => setFormData(prev => ({ ...prev, secret: e.target.value }))} />
                <Button type="button" variant="outline" aria-pressed={showSecret} onClick={() => setShowSecret(!showSecret)}>{showSecret ? '隐藏' : '显示'}</Button>
              </div>
              <p className="text-xs text-muted-foreground">可粘贴含空格或小写字母的密钥，保存时自动整理。</p>
            </TabsContent>
          </Tabs>
          <AccountDetailsFields id="add" value={formData} onChange={patch => setFormData(prev => ({ ...prev, ...patch }))} groups={groups} nameRef={nameInput} />
        </fieldset>
        {isReading && <p role="status" className="text-sm text-muted-foreground">正在识别二维码…</p>}
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={isSaving} onClick={close}>取消</Button>
          <Button type="submit" disabled={isSaving || isReading}>{isSaving ? '添加中…' : '添加账户'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
