'use client';

import React, { useState, useRef } from 'react';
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
import { TauriClient } from '@/lib/tauri-client';
import { Group } from '@/types';
import { Plus, Trash2, Edit, ChevronUp, ChevronDown } from 'lucide-react';

interface ManageGroupsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  groups: Group[];
}

export function ManageGroupsModal({
  isOpen,
  onClose,
  onSuccess,
  groups,
}: ManageGroupsModalProps) {
  const [newGroupName, setNewGroupName] = useState('');
  const [editingGroup, setEditingGroup] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const operation = useRef(false);
  const handleClose = () => {
    if (operation.current) return;
    setNewGroupName(''); setEditingGroup(null); setEditName('');
    onClose();
  };

  const handleAddGroup = async () => {
    if (!newGroupName.trim()) {
      alert('请输入分组名称');
      return;
    }

    if (operation.current) return;
    operation.current = true;
    setIsLoading(true);
    try {
      await TauriClient.createGroup(newGroupName.trim());
      setNewGroupName('');
      // 等待刷新完成
      await onSuccess();
      alert('分组创建成功！');
    } catch (error) {
      console.error('Failed to create group:', error);
      const errorMsg = String(error);
      if (errorMsg.includes('already exists')) {
        alert('分组已存在！');
      } else {
        alert('创建分组失败: ' + error);
      }
    } finally {
      operation.current = false;
      setIsLoading(false);
    }
  };

  const handleDeleteGroup = async (groupName: string) => {
    const confirmed = window.confirm(
      `确定要删除分组"${groupName}"吗？\n该分组下的账户将移至"默认"分组。`
    );

    if (!confirmed) return;

    if (operation.current) return;
    operation.current = true;
    setIsLoading(true);
    try {
      await TauriClient.deleteGroup(groupName);
      await onSuccess();
      alert('分组删除成功！');
    } catch (error) {
      console.error('Failed to delete group:', error);
      alert('删除分组失败: ' + error);
    } finally {
      operation.current = false;
      setIsLoading(false);
    }
  };

  const startEdit = (groupName: string) => {
    setEditingGroup(groupName);
    setEditName(groupName);
  };

  const cancelEdit = () => {
    setEditingGroup(null);
    setEditName('');
  };

  const handleRenameGroup = async () => {
    if (!editName.trim() || !editingGroup) {
      alert('请输入新的分组名称');
      return;
    }

    if (editName.trim() === editingGroup) {
      cancelEdit();
      return;
    }

    if (operation.current) return;
    operation.current = true;
    setIsLoading(true);
    try {
      // 使用 renameGroup 命令
      await TauriClient.renameGroup(editingGroup, editName.trim());
      alert('分组重命名成功！');
      cancelEdit();
      await onSuccess();
    } catch (error) {
      console.error('Failed to rename group:', error);
      alert('重命名分组失败: ' + error);
    } finally {
      operation.current = false;
      setIsLoading(false);
    }
  };

  const handleReorder = async (groupName: string, direction: 'up' | 'down') => {
    if (operation.current) return;
    operation.current = true;
    setIsLoading(true);
    try {
      await TauriClient.reorderGroup(groupName, direction);
      await onSuccess();
    } catch (error) {
      console.error('Failed to reorder group:', error);
      alert('排序失败: ' + error);
    } finally {
      operation.current = false;
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open) handleClose(); }}>
      <DialogContent className="sm:max-w-[500px]" closeDisabled={isLoading}>
        <DialogHeader>
          <DialogTitle>管理分组</DialogTitle>
          <DialogDescription>
            创建、编辑或删除账户分组。删除分组时，账户会移至默认分组。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* 添加新分组 */}
          <div className="space-y-2">
            <Label>添加新分组</Label>
            <div className="flex gap-2">
              <Input
                placeholder="输入分组名称"
                disabled={isLoading}
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleAddGroup();
                  }
                }}
              />
              <Button 
                onClick={handleAddGroup} 
                disabled={isLoading || !newGroupName.trim()}
              >
                <Plus className="h-4 w-4 mr-2" />
                添加
              </Button>
            </div>
          </div>

          {/* 现有分组列表 */}
          <div className="space-y-2">
            <Label>现有分组 ({groups.length})</Label>
            <div className="border rounded-lg max-h-[300px] overflow-y-auto">
              {groups.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  还没有分组，请添加第一个分组
                </div>
              ) : (
                <div className="divide-y">
                  {groups.map((group) => (
                    <div
                      key={group.name}
                      className="p-3 flex items-center justify-between hover:bg-muted/50"
                    >
                      {editingGroup === group.name ? (
                        // 编辑模式
                        <div className="flex-1 flex gap-2">
                          <Input
                            value={editName}
                            disabled={isLoading}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                handleRenameGroup();
                              } else if (e.key === 'Escape') {
                                cancelEdit();
                              }
                            }}
                            className="flex-1"
                            autoFocus
                          />
                          <Button 
                            size="sm" 
                            onClick={handleRenameGroup}
                            disabled={isLoading}
                          >
                            保存
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={cancelEdit}
                            disabled={isLoading}
                          >
                            取消
                          </Button>
                        </div>
                      ) : (
                        // 显示模式
                        <>
                          <div className="flex gap-2 flex-shrink-0">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleReorder(group.name, 'up')}
                              disabled={isLoading}
                              title="上移"
                            >
                              <ChevronUp className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleReorder(group.name, 'down')}
                              disabled={isLoading}
                              title="下移"
                            >
                              <ChevronDown className="h-4 w-4" />
                            </Button>
                          </div>
                          <div className="flex-1">
                            <div className="font-medium">{group.name}</div>
                            <div className="text-sm text-muted-foreground">
                              {group.count} 个账户
                            </div>
                          </div>
                          <div className="flex gap-2 flex-shrink-0">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => startEdit(group.name)}
                              disabled={isLoading || group.name === '默认'}
                              title={group.name === '默认' ? '默认分组不能重命名' : '编辑分组'}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDeleteGroup(group.name)}
                              disabled={isLoading}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

