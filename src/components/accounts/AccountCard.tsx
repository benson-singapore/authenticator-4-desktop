'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Account } from '@/types';
import { Edit, Copy, Trash2, Download, ChevronUp, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';

interface AccountCardProps {
  account: Account;
  onEdit: (account: Account) => void;
  onDelete: (accountId: string) => void;
  onCopy: (code: string) => void;
  onExport?: (accountId: string) => void;
  onReorder?: (accountId: string, direction: 'up' | 'down') => void;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  onSelect?: (accountId: string, selected: boolean) => void;
  isFirst?: boolean;
  isLast?: boolean;
}

export function AccountCard({
  account,
  onEdit,
  onDelete,
  onCopy,
  onExport,
  onReorder,
  isSelectionMode = false,
  isSelected = false,
  onSelect,
  isFirst = false,
  isLast = false,
}: AccountCardProps) {
  const [remainingTime, setRemainingTime] = useState(account.remaining_seconds);
  const [currentCode, setCurrentCode] = useState(account.code);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCurrentCode(account.code);
    setRemainingTime(account.remaining_seconds);
  }, [account.code, account.remaining_seconds]);

  const progress = (remainingTime / 30) * 100;
  const isExpiring = remainingTime <= 5;

  const handleCopy = () => {
    onCopy(currentCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const formatCode = (code: string) => {
    return code.slice(0, 3) + ' ' + code.slice(3, 6);
  };

  return (
    <Card className={cn(
      "p-4 hover:shadow-md transition-shadow w-full",
      isSelected && "ring-2 ring-primary"
    )}>
      <div className="flex items-center gap-4 w-full">
        {/* Selection Checkbox */}
        {isSelectionMode && onSelect && (
          <Checkbox
            checked={isSelected}
            onCheckedChange={(checked) => onSelect(account.id, checked as boolean)}
            className="flex-shrink-0"
          />
        )}
        
        {/* Color Tag */}
        <div
          className="w-1 h-12 rounded-full flex-shrink-0"
          style={{ backgroundColor: account.color_tag || '#3B82F6' }}
        />

        {/* Account Info */}
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm truncate">
            {account.name}
          </div>
          <div className="text-xs text-muted-foreground">
            {account.issuer && `${account.issuer} • `}{account.group}
          </div>
        </div>

        {/* Code Section */}
        <div className="flex items-center gap-3">
          {/* Progress Circle */}
          <div
            className="relative w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
            style={{
              background: `conic-gradient(${
                isExpiring ? '#EF4444' : '#22C55E'
              } ${progress}%, #E5E7EB 0)`,
            }}
          >
            <div className="absolute inset-1 bg-background rounded-full flex items-center justify-center">
              <span className={cn(
                "text-xs font-semibold",
                isExpiring && "text-destructive"
              )}>
                {remainingTime}
              </span>
            </div>
          </div>

          {/* Code Display */}
          <button
            onClick={handleCopy}
            className={cn(
              "font-mono text-base font-semibold px-3 py-2 rounded-md transition-colors min-w-[100px] text-center",
              copied 
                ? "bg-green-100 text-green-700" 
                : "bg-muted text-primary hover:bg-muted/80"
            )}
          >
            {copied ? '已复制' : formatCode(currentCode)}
          </button>
        </div>

        {/* Actions */}
        <div className="flex gap-1 flex-shrink-0">
          {/* Sort buttons */}
          {onReorder && (
            <div className="flex flex-col gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onReorder(account.id, 'up')}
                title="向上移动"
                disabled={isFirst}
                className="h-4 w-4 p-0"
              >
                <ChevronUp className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onReorder(account.id, 'down')}
                title="向下移动"
                disabled={isLast}
                className="h-4 w-4 p-0"
              >
                <ChevronDown className="h-3 w-3" />
              </Button>
            </div>
          )}
          
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onEdit(account)}
            title="编辑"
          >
            <Edit className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleCopy}
            title="复制"
          >
            <Copy className="h-4 w-4" />
          </Button>
          {onExport && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onExport(account.id)}
              title="导出"
            >
              <Download className="h-4 w-4" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDelete(account.id)}
            title="删除"
            className="text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}

