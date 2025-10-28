'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TauriClient } from '@/lib/tauri-client';
import { Account } from '@/types';
import { QrCode, Download } from 'lucide-react';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  selectedAccounts?: string[]; // IDs of selected accounts
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  accounts,
  selectedAccounts,
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [qrCodeData, setQrCodeData] = useState<string | null>(null);
  const [exportedData, setExportedData] = useState<any>(null);
  const [step, setStep] = useState<'verify' | 'qrcode'>('verify');

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setPassword('');
      setError('');
      setQrCodeData(null);
      setExportedData(null);
      setStep('verify');
    }
  }, [isOpen]);

  const accountsToExport = selectedAccounts && selectedAccounts.length > 0
    ? accounts.filter(acc => selectedAccounts.includes(acc.id))
    : accounts;

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!password) {
      setError('请输入密码');
      return;
    }

    setIsLoading(true);

    try {
      // Verify password
      const isValid = await TauriClient.verifyMasterPassword(password);
      if (!isValid) {
        setError('密码错误');
        setPassword('');
        return;
      }

      // Generate export data
      const accountIds = accountsToExport.map(acc => acc.id);
      const result = await TauriClient.exportAccounts(accountIds);
      
      setExportedData(result);
      setQrCodeData(result.qr_code_data);
      setStep('qrcode');
    } catch (err) {
      setError('导出失败: ' + err);
      console.error('Export error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownload = async () => {
    if (!exportedData) return;

    try {
      const result = await TauriClient.saveExportToFile(exportedData);
      alert(`已保存到: ${result.path}`);
      onClose();
    } catch (err) {
      setError('保存失败: ' + err);
    }
  };

  const handleClose = () => {
    setPassword('');
    setError('');
    setQrCodeData(null);
    setExportedData(null);
    setStep('verify');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>导出账户</DialogTitle>
          <DialogDescription>
            {step === 'verify' 
              ? '请输入密码以导出账户数据'
              : `导出 ${accountsToExport.length} 个账户`
            }
          </DialogDescription>
        </DialogHeader>

        {step === 'verify' ? (
          <form onSubmit={handleVerifyPassword} className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                将导出以下账户：
              </p>
              <ScrollArea className="h-32 border rounded-md p-3">
                <ul className="space-y-1 text-sm">
                  {accountsToExport.map(acc => (
                    <li key={acc.id} className="flex items-center gap-2">
                      <span className="text-muted-foreground">•</span>
                      <span>{acc.name}</span>
                      {acc.issuer && (
                        <span className="text-muted-foreground">({acc.issuer})</span>
                      )}
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            </div>

            <div className="space-y-2">
              <Label htmlFor="export-password">确认密码</Label>
              <Input
                id="export-password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                placeholder="输入主密码"
                autoFocus
                disabled={isLoading}
              />
              {error && (
                <p className="text-sm text-destructive">{error}</p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={isLoading}
              >
                取消
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? '验证中...' : '导出'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {/* QR Code Display */}
            <div className="flex flex-col items-center space-y-4">
              {qrCodeData ? (
                <div className="border rounded-lg p-4 bg-white">
                  <img 
                    src={qrCodeData} 
                    alt="Export QR Code" 
                    className="w-64 h-64"
                  />
                </div>
              ) : (
                <div className="w-64 h-64 border rounded-lg flex items-center justify-center">
                  <QrCode className="w-16 h-16 text-muted-foreground" />
                </div>
              )}
              
              <p className="text-sm text-muted-foreground text-center">
                扫描二维码以在其他设备导入这些账户
              </p>
            </div>

            {/* Export Info */}
            <div className="space-y-2 p-4 bg-muted rounded-lg">
              <p className="text-sm font-medium">导出信息</p>
              <ul className="text-xs space-y-1 text-muted-foreground">
                <li>• 账户数量: {accountsToExport.length}</li>
                <li>• 数据已加密</li>
                <li>• 需要使用相同密码导入</li>
              </ul>
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={handleDownload}>
                <Download className="w-4 h-4 mr-2" />
                保存为文件
              </Button>
              <Button onClick={handleClose}>
                完成
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

