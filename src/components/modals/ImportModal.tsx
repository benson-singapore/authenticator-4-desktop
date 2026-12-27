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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TauriClient } from '@/lib/tauri-client';
import { parseOTP } from '@/lib/account-form';
import { Upload, QrCode, CheckCircle, Image as ImageIcon } from 'lucide-react';
import jsQR from 'jsqr';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [importMethod, setImportMethod] = useState<'qr' | 'file'>('qr');
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setPassword('');
      setError('');
      setSuccess('');
      setUploadedImage(null);
    }
  }, [isOpen]);

  const parseQRCode = (imageData: ImageData): string | null => {
    const code = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'dontInvert',
    });
    return code ? code.data : null;
  };

  // 解码 Google Authenticator Migration 格式（Protocol Buffers）
  const parseGoogleAuthMigration = (dataParam: string): { secret: string; issuer: string; name: string }[] => {
    try {
      // Base64 解码
      const binaryString = atob(dataParam);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      const accounts: { secret: string; issuer: string; name: string }[] = [];
      let offset = 0;

      // 简单的 Protocol Buffers 解析
      while (offset < bytes.length) {
        if (bytes[offset] !== 0x0a) { // Field 1, wire type 2 (length-delimited)
          offset++;
          continue;
        }
        offset++;

        // 读取长度
        const length = bytes[offset++];
        const endOffset = offset + length;

        let secret = '';
        let name = '';
        let issuer = '';

        // 解析账户数据
        while (offset < endOffset && offset < bytes.length) {
          const fieldNumber = bytes[offset] >> 3;
          const wireType = bytes[offset] & 0x07;
          offset++;

          if (wireType === 2) { // Length-delimited
            const fieldLength = bytes[offset++];
            const fieldData = bytes.slice(offset, offset + fieldLength);

            if (fieldNumber === 1) { // Secret
              // 转换为 Base32
              const base32Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
              let base32 = '';
              let bits = 0;
              let value = 0;
              
              for (let i = 0; i < fieldData.length; i++) {
                value = (value << 8) | fieldData[i];
                bits += 8;
                
                while (bits >= 5) {
                  base32 += base32Chars[(value >> (bits - 5)) & 0x1F];
                  bits -= 5;
                }
              }
              
              if (bits > 0) {
                base32 += base32Chars[(value << (5 - bits)) & 0x1F];
              }
              
              secret = base32;
            } else if (fieldNumber === 2) { // Name
              name = new TextDecoder().decode(fieldData);
            } else if (fieldNumber === 3) { // Issuer
              issuer = new TextDecoder().decode(fieldData);
            }

            offset += fieldLength;
          } else if (wireType === 0) { // Varint
            // Skip varint
            while (offset < bytes.length && bytes[offset] & 0x80) {
              offset++;
            }
            offset++;
          } else {
            offset++;
          }
        }

        if (secret) {
          accounts.push({ secret, name, issuer });
        }
      }

      return accounts;
    } catch (error) {
      console.error('Failed to parse Google Auth Migration:', error);
      throw new Error('无法解析 Google Authenticator 迁移数据');
    }
  };

  const parseOtpAuthUrl = (url: string) => {
    try {
      const urlObj = new URL(url);
      
      // 处理 Google Authenticator Migration 格式
      if (urlObj.protocol === 'otpauth-migration:') {
        const dataParam = urlObj.searchParams.get('data');
        if (!dataParam) {
          throw new Error('迁移数据为空');
        }

        const accounts = parseGoogleAuthMigration(dataParam);
        return accounts;
      }

      // 处理标准 otpauth:// 格式
      if (urlObj.protocol === 'otpauth:') {
        const secret = urlObj.searchParams.get('secret');
        const issuer = urlObj.searchParams.get('issuer');
        const pathParts = urlObj.pathname.split(':');
        const accountName = pathParts.length > 1 ? pathParts[1] : pathParts[0].replace(/^\//, '');

        if (!secret) {
          throw new Error('二维码中没有找到秘钥信息');
        }

        return [{
          secret,
          issuer: issuer || '',
          name: accountName || '',
        }];
      }
      
      throw new Error('不支持的URL格式');
    } catch (error) {
      console.error('Failed to parse OTP Auth URL:', error);
      throw new Error(error instanceof Error ? error.message : '无法解析二维码，请确保是有效的认证码二维码');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file type
    if (!file.type.startsWith('image/')) {
      setError('请上传图片文件');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const reader = new FileReader();
      
      reader.onload = async (event) => {
        const imageUrl = event.target?.result as string;
        setUploadedImage(imageUrl);

        // Create an image element to get image data
        const img = new Image();
        img.onload = async () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          
          if (!ctx) {
            setError('无法处理图片');
            setIsLoading(false);
            return;
          }

          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

          // Parse QR code
          const qrData = parseQRCode(imageData);
          
          if (!qrData) {
            setError('无法识别二维码，请确保图片清晰且包含二维码');
            setIsLoading(false);
            return;
          }

          // Try to import
          try {
            // Check if it's Google Auth Migration format
            if (qrData.startsWith('otpauth-migration://')) {
              console.log('Detected Google Auth Migration format');
              await handleGoogleAuthMigration(qrData);
            } else {
              console.log('Trying to import as standard format');
              await handleQRImport(qrData);
            }
          } catch (err) {
            console.error('Import error:', err);
            setError('导入失败: ' + err);
          }
          
          setIsLoading(false);
        };

        img.onerror = () => {
          setError('无法加载图片');
          setIsLoading(false);
        };

        img.src = imageUrl;
      };

      reader.onerror = () => {
        setError('读取文件失败');
        setIsLoading(false);
      };

      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Failed to process image:', error);
      setError('处理图片失败: ' + error);
      setIsLoading(false);
    }
  };

  const handleGoogleAuthMigration = async (qrData: string) => {
    setError('');
    setIsLoading(true);

    try {
      // Parse migration data to get accounts
      const accounts = parseOtpAuthUrl(qrData);
      
      if (accounts.length === 0) {
        setError('未能从迁移数据中解析出账户');
        setIsLoading(false);
        return;
      }

      // Import each account
      let importedCount = 0;
      for (const account of accounts) {
        try {
          await TauriClient.createAccount({
            name: account.name || 'Unknown',
            issuer: account.issuer || '',
            secret: account.secret,
            group: '默认', // Use default group for imported accounts
          });
          importedCount++;
        } catch (err) {
          console.error(`Failed to import account ${account.name}:`, err);
        }
      }

      if (importedCount > 0) {
        setSuccess(`成功导入 ${importedCount} 个账户`);
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 1500);
      } else {
        setError('未能导入任何账户');
      }
    } catch (err) {
      setError('导入失败: ' + err);
      console.error('Migration import error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleQRImport = async (qrData: string) => {
    setError('');
    setIsLoading(true);

    try {
      console.log('Importing QR data, length:', qrData.length);
      
      let importedCount: number;
      if (qrData.startsWith('otpauth://')) {
        const { name, issuer, secret } = parseOTP(qrData);
        await TauriClient.createAccount({ name: name || 'TOTP 账户', issuer, secret, group: '默认' });
        importedCount = 1;
      } else {
        const result = await TauriClient.importFromQR(qrData, password || undefined);
        importedCount = result.imported_count;
      }
      
      if (importedCount > 0) {
        setSuccess(`成功导入 ${importedCount} 个账户`);
      } else {
        setError('未能导入任何账户');
      }
      
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1500);
    } catch (err) {
      setError('导入失败: ' + err);
      console.error('Import error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Open file picker via Tauri
      const filePath = await TauriClient.pickFile();
      if (!filePath) {
        setIsLoading(false);
        return;
      }

      const result = await TauriClient.importFromFile(filePath, password || undefined);
      setSuccess(`成功导入 ${result.imported_count} 个账户`);
      
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1500);
    } catch (err) {
      setError('导入失败: ' + err);
      console.error('Import error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setPassword('');
    setError('');
    setSuccess('');
    setUploadedImage(null);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>导入账户</DialogTitle>
          <DialogDescription>
            从二维码图片或文件导入账户数据
          </DialogDescription>
        </DialogHeader>

        <Tabs value={importMethod} onValueChange={(v) => setImportMethod(v as 'qr' | 'file')}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="qr">
              <QrCode className="w-4 h-4 mr-2" />
              上传二维码
            </TabsTrigger>
            <TabsTrigger value="file">
              <Upload className="w-4 h-4 mr-2" />
              从文件导入
            </TabsTrigger>
          </TabsList>

          <TabsContent value="qr" className="space-y-4">
            <div className="space-y-4">
              {/* Upload Section */}
              <div className="space-y-2">
                <Label htmlFor="qr-upload">上传二维码图片</Label>
                <div className="flex flex-col gap-3">
                  <div className="relative">
                    <Input
                      id="qr-upload"
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="cursor-pointer"
                      disabled={isLoading}
                    />
                  </div>
                  
                  {uploadedImage && (
                    <div className="border rounded-lg p-4 bg-muted/30">
                      <img 
                        src={uploadedImage} 
                        alt="上传的二维码" 
                        className="max-w-full h-auto max-h-48 mx-auto rounded"
                      />
                    </div>
                  )}
                  
                  <p className="text-xs text-muted-foreground">
                    支持 PNG、JPG、JPEG 等图片格式。上传后将自动识别并导入账户。
                  </p>
                </div>
              </div>

              {/* Password field (optional) */}
              <div className="space-y-2">
                <Label htmlFor="qr-password">密码（如需要）</Label>
                <Input
                  id="qr-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="如果导出时使用了密码"
                  disabled={isLoading}
                />
              </div>

              {error && (
                <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                  <p className="text-sm text-destructive">{error}</p>
                </div>
              )}

              {success && (
                <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-md">
                  <CheckCircle className="w-4 h-4 text-green-600" />
                  <p className="text-sm text-green-600">{success}</p>
                </div>
              )}

              {isLoading && (
                <div className="text-center py-4">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                  <p className="text-sm text-muted-foreground mt-2">处理中...</p>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="file" className="space-y-4">
            <form onSubmit={handleFileImport} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="file-password">密码（如需要）</Label>
                <Input
                  id="file-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="输入导出时使用的密码"
                  disabled={isLoading}
                />
              </div>

              <div className="p-4 border-2 border-dashed rounded-lg text-center">
                <Upload className="w-12 h-12 mx-auto mb-3 text-muted-foreground" />
                <p className="text-sm text-muted-foreground mb-2">
                  点击下方按钮选择导出的备份文件
                </p>
                <p className="text-xs text-muted-foreground">
                  支持 .txt 和 .json 格式
                </p>
              </div>

              {error && (
                <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                  <p className="text-sm text-destructive">{error}</p>
                </div>
              )}

              {success && (
                <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-md">
                  <CheckCircle className="w-4 h-4 text-green-600" />
                  <p className="text-sm text-green-600">{success}</p>
                </div>
              )}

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
                  {isLoading ? '导入中...' : '选择文件'}
                </Button>
              </div>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
