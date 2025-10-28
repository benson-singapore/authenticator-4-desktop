'use client';

import React, { useState } from 'react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Upload, KeyRound } from 'lucide-react';
import { TauriClient } from '@/lib/tauri-client';
import jsQR from 'jsqr';

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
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

export function AddAccountModal({
  isOpen,
  onClose,
  onSuccess,
  groups,
}: AddAccountModalProps) {
  // 默认分组：如果没有分组则使用"默认"
  const defaultGroup = groups.length > 0 ? groups[0] : '默认';
  
  const [activeTab, setActiveTab] = useState<'manual' | 'upload'>('upload');
  const [formData, setFormData] = useState({
    name: '',
    issuer: '',
    secret: '',
    group: defaultGroup,
    colorTag: '#3B82F6',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);

  const resetForm = () => {
    setFormData({
      name: '',
      issuer: '',
      secret: '',
      group: groups.length > 0 ? groups[0] : '默认',
      colorTag: '#3B82F6',
    });
    setUploadedImage(null);
    setActiveTab('upload');
  };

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
        if (accounts.length === 0) {
          throw new Error('未找到有效账户');
        }

        // 如果有多个账户，只返回第一个（或者可以提示用户）
        if (accounts.length > 1) {
          alert(`检测到 ${accounts.length} 个账户，当前仅导入第一个账户：${accounts[0].name || accounts[0].issuer}`);
        }

        return accounts[0];
      }

      // 处理标准 otpauth:// 格式
      if (urlObj.protocol !== 'otpauth:') {
        throw new Error('不是有效的 OTP Auth URL');
      }

      const secret = urlObj.searchParams.get('secret');
      const issuer = urlObj.searchParams.get('issuer');
      const pathParts = urlObj.pathname.split(':');
      const accountName = pathParts.length > 1 ? pathParts[1] : pathParts[0].replace(/^\//, '');

      if (!secret) {
        throw new Error('二维码中没有找到秘钥信息');
      }

      return {
        secret,
        issuer: issuer || '',
        name: accountName || '',
      };
    } catch (error) {
      console.error('Failed to parse OTP Auth URL:', error);
      throw new Error(error instanceof Error ? error.message : '无法解析二维码，请确保是有效的 Google Authenticator 二维码');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check file type
    if (!file.type.startsWith('image/')) {
      alert('请上传图片文件');
      return;
    }

    setIsLoading(true);

    try {
      const reader = new FileReader();
      
      reader.onload = async (event) => {
        const imageUrl = event.target?.result as string;
        setUploadedImage(imageUrl);

        // Create an image element to get image data
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          
          if (!ctx) {
            alert('无法处理图片');
            setIsLoading(false);
            return;
          }

          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

          // Parse QR code
          const qrData = parseQRCode(imageData);
          
          if (!qrData) {
            alert('无法识别二维码，请确保图片清晰且包含二维码');
            setIsLoading(false);
            return;
          }

          // Parse OTP Auth URL
          try {
            const parsed = parseOtpAuthUrl(qrData);
            
            // 调试日志
            console.log('=== QR Code Parse Result ===');
            console.log('Name:', parsed.name);
            console.log('Issuer:', parsed.issuer);
            console.log('Secret:', parsed.secret);
            console.log('Secret Length:', parsed.secret.length);
            console.log('===========================');
            
            setFormData(prev => ({
              ...prev,
              secret: parsed.secret,
              issuer: parsed.issuer,
              name: parsed.name || prev.name,
            }));
            alert(`二维码识别成功！\n\n账户：${parsed.name}\n发行方：${parsed.issuer}\n秘钥长度：${parsed.secret.length} 字符\n\n请检查并完善信息`);
          } catch (error) {
            console.error('QR Parse Error:', error);
            alert(error instanceof Error ? error.message : '解析二维码失败');
          }
          
          setIsLoading(false);
        };

        img.onerror = () => {
          alert('无法加载图片');
          setIsLoading(false);
        };

        img.src = imageUrl;
      };

      reader.onerror = () => {
        alert('读取文件失败');
        setIsLoading(false);
      };

      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Failed to process image:', error);
      alert('处理图片失败: ' + error);
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.secret.trim()) {
      alert('请输入秘钥或上传二维码');
      return;
    }

    setIsLoading(true);

    try {
      await TauriClient.createAccount({
        name: formData.name,
        issuer: formData.issuer || undefined,
        secret: formData.secret,
        group: formData.group,
        color_tag: formData.colorTag,
      });

      resetForm();
      onSuccess();
      onClose();
      alert('账户添加成功！');
    } catch (error) {
      console.error('Failed to create account:', error);
      alert('添加账户失败: ' + error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open) {
        resetForm();
        onClose();
      }
    }}>
      <DialogContent className="sm:max-w-[500px] max-h-[600px] flex flex-col">
        <DialogHeader>
          <DialogTitle>添加新账户</DialogTitle>
          <DialogDescription>
            通过上传二维码图片或手动输入秘钥添加新的认证账户
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto pr-2">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'manual' | 'upload')}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="upload" className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                上传二维码
              </TabsTrigger>
              <TabsTrigger value="manual" className="flex items-center gap-2">
                <KeyRound className="h-4 w-4" />
                手动输入
              </TabsTrigger>
            </TabsList>

            <TabsContent value="upload" className="space-y-4 mt-4">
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
                    支持 PNG、JPG、JPEG 等图片格式。上传后将自动识别二维码信息。
                  </p>
                </div>
              </div>

              {/* Always show form fields in upload mode */}
              <div className="space-y-2">
                <Label htmlFor="upload-name">账户名称 *</Label>
                <Input
                  id="upload-name"
                  placeholder="例如：Gmail"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, name: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="upload-issuer">发行方（可选）</Label>
                <Input
                  id="upload-issuer"
                  placeholder="例如：Google"
                  value={formData.issuer}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, issuer: e.target.value }))
                  }
                />
              </div>

              {formData.secret && (
                <div className="space-y-2">
                  <Label htmlFor="upload-secret">秘钥 *</Label>
                  <Input
                    id="upload-secret"
                    placeholder="自动识别的秘钥"
                    value={formData.secret}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, secret: e.target.value }))
                    }
                    required
                    readOnly
                    className="bg-muted/50"
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="upload-group">分组 *</Label>
                <Select
                  value={formData.group || '默认'}
                  onValueChange={(value) =>
                    setFormData((prev) => ({ ...prev, group: value }))
                  }
                >
                  <SelectTrigger id="upload-group">
                    <SelectValue placeholder="选择分组" />
                  </SelectTrigger>
                  <SelectContent>
                    {groups.length === 0 ? (
                      <SelectItem value="默认">默认</SelectItem>
                    ) : (
                      groups.map((group) => (
                        group && group.trim() ? (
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
                      onClick={() =>
                        setFormData((prev) => ({ ...prev, colorTag: color.value }))
                      }
                      className={`w-10 h-10 rounded-full border-2 transition-all ${
                        formData.colorTag === color.value
                          ? 'border-primary ring-2 ring-primary ring-offset-2'
                          : 'border-transparent hover:border-muted-foreground'
                      }`}
                      style={{ backgroundColor: color.value }}
                      title={color.label}
                    />
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="manual" className="space-y-4 mt-4">
              {/* Manual Input Section */}
              <div className="space-y-2">
                <Label htmlFor="name">账户名称 *</Label>
                <Input
                  id="name"
                  placeholder="例如：Gmail"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, name: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="issuer">发行方（可选）</Label>
                <Input
                  id="issuer"
                  placeholder="例如：Google"
                  value={formData.issuer}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, issuer: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="secret">秘钥 *</Label>
                <Input
                  id="secret"
                  placeholder="输入 Base32 编码的秘钥"
                  value={formData.secret}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, secret: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="group">分组 *</Label>
                <Select
                  value={formData.group || '默认'}
                  onValueChange={(value) =>
                    setFormData((prev) => ({ ...prev, group: value }))
                  }
                >
                  <SelectTrigger id="group">
                    <SelectValue placeholder="选择分组" />
                  </SelectTrigger>
                  <SelectContent>
                    {groups.length === 0 ? (
                      <SelectItem value="默认">默认</SelectItem>
                    ) : (
                      groups.map((group) => (
                        group && group.trim() ? (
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
                      onClick={() =>
                        setFormData((prev) => ({ ...prev, colorTag: color.value }))
                      }
                      className={`w-10 h-10 rounded-full border-2 transition-all ${
                        formData.colorTag === color.value
                          ? 'border-primary ring-2 ring-primary ring-offset-2'
                          : 'border-transparent hover:border-muted-foreground'
                      }`}
                      style={{ backgroundColor: color.value }}
                      title={color.label}
                    />
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                resetForm();
                onClose();
              }}
              disabled={isLoading}
            >
              取消
            </Button>
            <Button type="submit" disabled={isLoading || !formData.secret.trim()}>
              {isLoading ? '处理中...' : '添加账户'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
