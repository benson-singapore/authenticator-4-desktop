'use client';

import { AppVersion } from '@/components/layout/AppVersion';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Lock } from 'lucide-react';

interface PasswordLockProps {
  onUnlock: (password: string) => Promise<boolean>;
  isFirstTime?: boolean;
}

export const PasswordLock: React.FC<PasswordLockProps> = ({ 
  onUnlock,
  isFirstTime = false 
}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!password.trim()) {
      setError('请输入密码');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const isValid = await onUnlock(password);
      if (!isValid) {
        setError('密码错误，请重试');
        setPassword('');
      }
    } catch (err) {
      setError('验证失败，请重试');
      console.error('Password verification error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-background flex items-center justify-center z-50">
      <div className="w-full max-w-md p-8 space-y-6">
        {/* Logo/Icon */}
        <div className="flex justify-center">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Lock className="w-8 h-8 text-primary" />
          </div>
        </div>

        {/* Title */}
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">
            {isFirstTime ? '欢迎使用 Google Auth Manager' : '已锁定'}
          </h1>
          <p className="text-muted-foreground">
            {isFirstTime ? '请设置主密码以保护您的账户' : '请输入密码解锁'}
          </p>
        </div>

        <AppVersion />

        {/* Password Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Input
              type="password"
              placeholder="输入密码"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              className="text-center text-lg h-12"
              autoFocus
              disabled={isLoading}
            />
            {error && (
              <p className="text-sm text-destructive text-center">{error}</p>
            )}
          </div>

          <Button
            type="submit"
            className="w-full h-12 text-lg"
            disabled={isLoading}
          >
            {isLoading ? '验证中...' : isFirstTime ? '设置密码' : '解锁'}
          </Button>
        </form>

        {!isFirstTime && (
          <p className="text-xs text-center text-muted-foreground">
            5分钟无操作后会自动锁定
          </p>
        )}
      </div>
    </div>
  );
};

