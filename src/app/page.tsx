'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import { AccountCard } from '@/components/accounts/AccountCard';
import { AddAccountModal } from '@/components/accounts/AddAccountModal';
import { EditAccountModal } from '@/components/accounts/EditAccountModal';
import { ManageGroupsModal } from '@/components/modals/ManageGroupsModal';
import { SettingsModal } from '@/components/modals/SettingsModal';
import { ExportModal, type ExportMode } from '@/components/modals/ExportModal';
import { ImportModal } from '@/components/modals/ImportModal';
import { PasswordLock } from '@/components/auth/PasswordLock';
import { ConfirmPasswordModal } from '@/components/modals/ConfirmPasswordModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAccountStore } from '@/store/accountStore';
import { TauriClient } from '@/lib/tauri-client';
import { Plus, Upload, Download, Search, Lock, CheckSquare, Square, Trash2 } from 'lucide-react';
import { Account } from '@/types';

export default function Home() {
  const {
    accounts,
    groups,
    selectedGroup,
    searchQuery,
    setAccounts,
    setGroups,
    setSelectedGroup,
    setSearchQuery,
    filteredAccounts,
  } = useAccountStore();

  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showManageGroupsModal, setShowManageGroupsModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [exportMode, setExportMode] = useState<ExportMode | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const accountLoadVersion = useRef(0);
  const [isLocked, setIsLocked] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [lastActivityTime, setLastActivityTime] = useState(Date.now());
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ type: 'single' | 'batch'; accountId?: string } | null>(null);

  useEffect(() => {
    initializeApp();
  }, []);

  const initializeApp = async () => {
    try {
      const settings = await TauriClient.getAppSettings();
      setHasPassword(settings.master_password_set);
      setIsLocked(settings.master_password_set);
      
      // If no password is set, load data immediately
      if (!settings.master_password_set) {
        loadAccounts();
        loadGroups();
      }
    } catch (error) {
      console.error('Failed to initialize app:', error);
      // If error, assume no password and try to load
      setHasPassword(false);
      setIsLocked(false);
      loadAccounts();
      loadGroups();
    }
  };

  useEffect(() => {
    if (isLocked) setExportMode(null);
    if (!isLocked) {
      loadAccounts();
      loadGroups();

      // Refresh accounts every second to update TOTP codes
      const interval = setInterval(() => {
        loadAccounts();
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [isLocked]);

  // Auto-lock after 5 minutes of inactivity
  useEffect(() => {
    if (!hasPassword || isLocked) return;

    const checkInactivity = setInterval(() => {
      const now = Date.now();
      const inactiveTime = now - lastActivityTime;
      const FIVE_MINUTES = 5 * 60 * 1000;

      if (inactiveTime >= FIVE_MINUTES) {
        setIsLocked(true);
      }
    }, 1000);

    return () => clearInterval(checkInactivity);
  }, [lastActivityTime, hasPassword, isLocked]);

  // Track user activity
  const resetActivityTimer = useCallback(() => {
    setLastActivityTime(Date.now());
  }, []);

  useEffect(() => {
    if (!hasPassword || isLocked) return;

    // Track mouse and keyboard activity
    window.addEventListener('mousemove', resetActivityTimer);
    window.addEventListener('keydown', resetActivityTimer);
    window.addEventListener('click', resetActivityTimer);
    window.addEventListener('scroll', resetActivityTimer);

    return () => {
      window.removeEventListener('mousemove', resetActivityTimer);
      window.removeEventListener('keydown', resetActivityTimer);
      window.removeEventListener('click', resetActivityTimer);
      window.removeEventListener('scroll', resetActivityTimer);
    };
  }, [hasPassword, isLocked, resetActivityTimer]);


  // 当编辑模态框关闭时，清空编辑状态
  useEffect(() => {
    if (!showEditModal) {
      setEditingAccount(null);
      setEditingAccountId(null);
    }
  }, [showEditModal]);

  const loadAccounts = async () => {
    const version = ++accountLoadVersion.current;
    try {
      const data = await TauriClient.getAllAccounts();
      if (version === accountLoadVersion.current) setAccounts(data);
    } catch (error) {
      if (version === accountLoadVersion.current) setFeedback('账户刷新失败，请检查应用状态；稍后会自动重试。');
    } finally {
      if (version === accountLoadVersion.current) setIsLoading(false);
    }
  };

  const handleAccountSaved = (account: Account, action: string) => {
    // Apply the committed response immediately and discard older polling responses.
    accountLoadVersion.current++;
    const state = useAccountStore.getState();
    const updated = [...state.accounts.filter(item => item.id !== account.id), account]
      .sort((a, b) => a.group.localeCompare(b.group) || a.sort_order - b.sort_order);
    setAccounts(updated);
    const names = Array.from(new Set([...state.groups.map(group => group.name), account.group]));
    setGroups(names.map(name => ({ name, count: updated.filter(item => item.group === name).length })));
    if (state.selectedGroup !== '全部账户' && state.selectedGroup !== account.group) setSelectedGroup(account.group);
    const query = state.searchQuery.toLowerCase();
    if (query && !account.name.toLowerCase().includes(query) && !account.issuer?.toLowerCase().includes(query)) setSearchQuery('');
    setFeedback(action);
    setIsLoading(false);
  };

  const loadGroups = async () => {
    try {
      const data = await TauriClient.getGroups();
      setGroups(data);
      const selected = useAccountStore.getState().selectedGroup;
      if (selected !== '全部账户' && !data.some(group => group.name === selected)) setSelectedGroup('全部账户');
    } catch (error) {
      console.error('❌ Failed to load groups:', error);
    }
  };

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
    }
  };

  const handleDelete = async (accountId: string) => {
    // 找到要删除的账户信息
    const account = accounts.find(acc => acc.id === accountId);
    const accountName = account ? account.name : '此账户';

    // 如果已设置密码：只显示密码确认弹窗（不再弹系统确认框，避免双弹窗）
    if (hasPassword) {
      setPendingDelete({ type: 'single', accountId });
      setShowConfirmPassword(true);
      return;
    }

    // 未设置密码：使用简单确认框后直接删除
    const confirmed = window.confirm(
      `⚠️ 确定要删除账户 "${accountName}" 吗？\n\n此操作无法撤销！`
    );
    if (!confirmed) return;

    try {
      await TauriClient.deleteAccount(accountId);
      await loadAccounts();
      await loadGroups();
    } catch (error) {
      console.error('Failed to delete account:', error);
      alert('❌ 删除失败: ' + error);
    }
  };

  const handleBatchDelete = async () => {
    if (selectedAccountIds.length === 0) {
      alert('请先选择要删除的账户');
      return;
    }

    const count = selectedAccountIds.length;
    // 批量删除：如果设置了密码，只显示密码弹窗；否则提示需先设置密码
    if (hasPassword) {
      setPendingDelete({ type: 'batch' });
      setShowConfirmPassword(true);
      return;
    }
    alert('请先设置主密码');
    return;
  };

  const handleEdit = (account: Account) => {
    // 只保存账户 ID，在 useEffect 中处理账户数据
    setEditingAccountId(account.id);
    setEditingAccount(account); // 立即设置，避免闪烁
    setShowEditModal(true);
  };

  const handleAddGroup = () => {
    setShowManageGroupsModal(true);
  };

  const handleSettings = () => {
    setShowSettingsModal(true);
  };

  const handleExport = () => {
    if (!hasPassword) {
      alert('请先设置密码才能使用导出功能');
      setShowSettingsModal(true);
      return;
    }
    setExportMode({ kind: 'backup', group: selectedGroup });
  };

  const handleExportSingle = (accountId: string) => {
    if (!hasPassword) {
      alert('请先设置密码才能使用导出功能');
      setShowSettingsModal(true);
      return;
    }
    setExportMode({ kind: 'totp', accountId });
  };

  const handleReorder = async (accountId: string, direction: 'up' | 'down') => {
    try {
      console.log(`Attempting to reorder account ${accountId} ${direction}`);
      const success = await TauriClient.reorderAccount(accountId, direction);
      console.log(`Reorder result: ${success}`);
      
      if (success) {
        await loadAccounts(); // 重新加载账户列表
      } else {
        // 已在边界，无法继续排序
        console.warn('Already at boundary, cannot reorder further');
      }
    } catch (error) {
      console.error('Reorder failed:', error);
      alert('排序失败: ' + error);
    }
  };

  const toggleSelectionMode = () => {
    setIsSelectionMode(!isSelectionMode);
    if (isSelectionMode) {
      // Exiting selection mode, clear selections
      setSelectedAccountIds([]);
    }
  };

  const handleSelectAccount = (accountId: string, selected: boolean) => {
    if (selected) {
      setSelectedAccountIds(prev => [...prev, accountId]);
    } else {
      setSelectedAccountIds(prev => prev.filter(id => id !== accountId));
    }
  };

  const handleSelectAll = () => {
    if (selectedAccountIds.length === filtered.length) {
      setSelectedAccountIds([]);
    } else {
      setSelectedAccountIds(filtered.map(acc => acc.id));
    }
  };

  const handleBatchExport = () => {
    if (selectedAccountIds.length === 0) {
      alert('请至少选择一个账户');
      return;
    }
    if (!hasPassword) {
      alert('请先设置密码才能使用导出功能');
      setShowSettingsModal(true);
      return;
    }
    setExportMode({ kind: 'backup', group: selectedGroup, accountIds: selectedAccountIds });
  };

  const handleImport = () => {
    setShowImportModal(true);
  };

  const handleLock = () => {
    if (hasPassword) {
      setIsLocked(true);
    } else {
      alert('请先设置密码');
      setShowSettingsModal(true);
    }
  };

  const handleUnlock = async (password: string): Promise<boolean> => {
    try {
      if (!hasPassword) {
        // First time setup
        await TauriClient.setMasterPassword(password);
        setHasPassword(true);
        setIsLocked(false);
        return true;
      } else {
        // Verify password
        const isValid = await TauriClient.verifyMasterPassword(password);
        if (isValid) {
          setIsLocked(false);
          resetActivityTimer();
        }
        return isValid;
      }
    } catch (error) {
      console.error('Unlock error:', error);
      return false;
    }
  };

  const filtered = filteredAccounts();
  const groupList = groups.filter((g) => g.name !== '全部账户');

  // Show lock screen if locked or no password set
  if (isLocked) {
    return (
      <PasswordLock 
        onUnlock={handleUnlock}
        isFirstTime={!hasPassword}
      />
    );
  }

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden">
      {/* Sidebar */}
      <Sidebar
        groups={groups}
        selectedGroup={selectedGroup}
        onSelectGroup={setSelectedGroup}
        onAddGroup={handleAddGroup}
        onSettings={handleSettings}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <div className="h-16 flex items-center px-6 gap-4 flex-shrink-0 pt-0">
          <div className="flex-1 max-w-xl relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="搜索账户..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 w-full"
            />
          </div>
          
          <div className="flex gap-2">
            <Button variant="outline" size="icon" onClick={handleImport} title="导入">
              <Upload className="h-4 w-4" />
            </Button>
            
            {isSelectionMode ? (
              <>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleSelectAll}
                  title={selectedAccountIds.length === filtered.length ? "取消全选" : "全选"}
                >
                  {selectedAccountIds.length === filtered.length ? (
                    <CheckSquare className="h-4 w-4 mr-1" />
                  ) : (
                    <Square className="h-4 w-4 mr-1" />
                  )}
                  {selectedAccountIds.length > 0 ? `已选 ${selectedAccountIds.length}` : '全选'}
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleBatchExport}
                  disabled={selectedAccountIds.length === 0}
                  title="导出选中"
                >
                  <Download className="h-4 w-4 mr-1" />
                  导出
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleBatchDelete}
                  disabled={selectedAccountIds.length === 0}
                  title="删除选中"
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  删除
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={toggleSelectionMode}
                  title="取消选择"
                >
                  取消
                </Button>
              </>
            ) : (
              <>
                <Button 
                  variant="outline" 
                  size="icon" 
                  onClick={toggleSelectionMode}
                  title="批量选择"
                >
                  <CheckSquare className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" onClick={handleExport} title="导出账户" aria-label="导出账户">
                  <Download className="h-4 w-4" />
                </Button>
              </>
            )}
            
            {hasPassword && (
              <Button variant="outline" size="icon" onClick={handleLock} title="锁定">
                <Lock className="h-4 w-4" />
              </Button>
            )}
            <Button onClick={() => setShowAddModal(true)} title="添加账户">
              <Plus className="h-4 w-4 mr-2" />
              添加账户
            </Button>
          </div>
        </div>

        {/* Accounts List */}
        {feedback && <div role="status" className="flex items-center justify-between gap-2 px-6 py-2 border-b text-sm">
          <span>{feedback}</span>
          <Button variant="ghost" size="sm" onClick={() => setFeedback('')}>关闭提示</Button>
        </div>}
        <div className="flex-1 overflow-hidden">
          <ScrollArea className="h-full">
            <div className="p-6 space-y-3">
            {isLoading ? (
              <div className="flex items-center justify-center h-64 text-muted-foreground">
                加载中...
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
                <div className="text-4xl mb-4">🔐</div>
                <div className="text-lg mb-2">
                  {accounts.length === 0 ? '还没有添加账户' : '没有找到匹配的账户'}
                </div>
                {accounts.length === 0 && (
                  <Button
                    onClick={() => setShowAddModal(true)}
                    className="mt-4"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    添加第一个账户
                  </Button>
                )}
              </div>
            ) : (
              filtered.map((account, index) => (
                <div key={account.id} className="group">
                  <AccountCard
                    account={account}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                    onCopy={handleCopy}
                    onExport={handleExportSingle}
                    onReorder={handleReorder}
                    isSelectionMode={isSelectionMode}
                    isSelected={selectedAccountIds.includes(account.id)}
                    onSelect={handleSelectAccount}
                    isFirst={index === 0}
                    isLast={index === filtered.length - 1}
                  />
                </div>
              ))
            )}
            </div>
          </ScrollArea>
        </div>
      </div>

      {/* Add Account Modal */}
      <AddAccountModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={account => handleAccountSaved(account, '账户已添加')}
        groups={groupList.map((g) => g.name)}
        selectedGroup={selectedGroup}
      />

      {/* Edit Account Modal */}
      <EditAccountModal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setEditingAccount(null);
          setEditingAccountId(null);
        }}
        onSuccess={account => handleAccountSaved(account, '修改已保存')}
        account={editingAccount}
        groups={groupList.map((g) => g.name)}
      />

      {/* Manage Groups Modal */}
      <ManageGroupsModal
        isOpen={showManageGroupsModal}
        onClose={() => setShowManageGroupsModal(false)}
        onSuccess={async () => { await Promise.all([loadAccounts(), loadGroups()]); }}
        groups={groups}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => {
          setShowSettingsModal(false);
          // Re-check password status after settings modal closes
          initializeApp();
        }}
        hasPassword={hasPassword}
      />

      {/* Export Modal */}
      {exportMode && (
        <ExportModal
          onClose={() => {
            setExportMode(null);
            if (exportMode.kind === 'backup' && exportMode.accountIds) {
              setSelectedAccountIds([]);
              setIsSelectionMode(false);
            }
          }}
          accounts={accounts}
          mode={exportMode}
        />
      )}

      {/* Import Modal */}
      <ImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onSuccess={() => {
          loadAccounts();
          loadGroups();
        }}
      />

      {/* Confirm Password Modal */}
      <ConfirmPasswordModal
        isOpen={showConfirmPassword}
        title={pendingDelete?.type === 'batch' ? '确认删除选中账户' : '确认删除账户'}
        description={
          pendingDelete?.type === 'batch'
            ? `该操作将删除所选账户，且不可恢复。`
            : (() => {
                const acc = accounts.find(a => a.id === pendingDelete?.accountId);
                const name = acc ? acc.name : '';
                return name ? `将删除账户 "${name}"，该操作不可恢复。` : '该操作不可恢复。';
              })()
        }
        onCancel={() => {
          setShowConfirmPassword(false);
          setPendingDelete(null);
        }}
        onConfirm={async (password: string) => {
          try {
            if (!pendingDelete) return;
            if (pendingDelete.type === 'single' && pendingDelete.accountId) {
              await TauriClient.deleteAccountWithPassword(pendingDelete.accountId, password);
            } else if (pendingDelete.type === 'batch') {
              await TauriClient.deleteAccountsBatch(selectedAccountIds, password);
              setSelectedAccountIds([]);
              setIsSelectionMode(false);
            }
            await loadAccounts();
            await loadGroups();
            setShowConfirmPassword(false);
            setPendingDelete(null);
          } catch (error) {
            throw error as any;
          }
        }}
      />
    </div>
  );
}

