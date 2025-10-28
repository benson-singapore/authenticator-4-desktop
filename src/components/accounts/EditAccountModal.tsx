'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TauriClient } from '@/lib/tauri-client';
import { Account } from '@/types';

interface EditAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  account: Account | null;
  groups: string[];
}

const COLOR_OPTIONS = [
  { value: '#3B82F6', label: '蓝色' },
  { value: '#EF4444', label: '红色' },
  { value: '#22C55E', label: '绿色' },
  { value: '#F59E0B', label: '橙色' },
  { value: '#A855F7', label: '紫色' },
  { value: '#EAB308', label: '黄色' },
];

export function EditAccountModal({
  isOpen,
  onClose,
  onSuccess,
  account,
  groups,
}: EditAccountModalProps) {
  // 默认分组
  const defaultGroup = groups.length > 0 ? groups[0] : '默认';
  
  const [formData, setFormData] = useState({
    name: '',
    issuer: '',
    group: defaultGroup,
    colorTag: '#3B82F6',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [hasUserEdited, setHasUserEdited] = useState(false);
  const [lastAccountId, setLastAccountId] = useState<string | null>(null);

  // 当模态框打开或账户 ID 变化时，初始化表单数据
  useEffect(() => {
    if (account && isOpen) {
      // 只在账户 ID 变化或首次打开时重置表单
      if (account.id !== lastAccountId) {
        setFormData({
          name: account.name,
          issuer: account.issuer || '',
          group: account.group || (groups.length > 0 ? groups[0] : '默认'),
          colorTag: account.color_tag || '#3B82F6',
        });
        setLastAccountId(account.id);
        setHasUserEdited(false);
      }
    }
    
    // 关闭时重置状态
    if (!isOpen) {
      setHasUserEdited(false);
      setLastAccountId(null);
    }
  }, [account?.id, isOpen, groups, lastAccountId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!account) return;
    
    setIsLoading(true);

    try {
      await TauriClient.updateAccount(
        account.id,
        formData.name,
        formData.group,
        formData.issuer || undefined,
        formData.colorTag
      );

      onSuccess();
      onClose();
      alert('账户更新成功！');
    } catch (error) {
      console.error('Failed to update account:', error);
      alert('更新账户失败: ' + error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!account) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>编辑账户</DialogTitle>
          <DialogDescription>
            修改账户信息（秘钥无法修改）
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">账户名称 *</Label>
              <Input
                id="edit-name"
                placeholder="例如：Gmail"
                value={formData.name}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, name: e.target.value }));
                  setHasUserEdited(true);
                }}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-issuer">发行方（可选）</Label>
              <Input
                id="edit-issuer"
                placeholder="例如：Google"
                value={formData.issuer}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, issuer: e.target.value }));
                  setHasUserEdited(true);
                }}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-group">分组</Label>
              <Select
                value={formData.group || '默认'}
                onValueChange={(value) => {
                  setFormData((prev) => ({ ...prev, group: value }));
                  setHasUserEdited(true);
                }}
              >
                <SelectTrigger id="edit-group">
                  <SelectValue placeholder="选择分组" />
                </SelectTrigger>
                <SelectContent>
                  {groups.length === 0 ? (
                    <SelectItem value="默认">默认</SelectItem>
                  ) : (
                    groups.map((group) => (
                      group ? (
                        <SelectItem key={group} value={group}>
                          {group}
                        </SelectItem>
                      ) : null
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>颜色标签</Label>
              <div className="flex gap-2">
                {COLOR_OPTIONS.map((color) => (
                  <button
                    key={color.value}
                    type="button"
                    onClick={() => {
                      setFormData((prev) => ({ ...prev, colorTag: color.value }));
                      setHasUserEdited(true);
                    }}
                    className="w-8 h-8 rounded-md transition-all"
                    style={{
                      backgroundColor: color.value,
                      border:
                        formData.colorTag === color.value
                          ? '2px solid #000'
                          : '2px solid transparent',
                      transform:
                        formData.colorTag === color.value ? 'scale(1.1)' : 'scale(1)',
                    }}
                    title={color.label}
                  />
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="mt-6">
            <Button type="button" variant="outline" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? '更新中...' : '更新'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

