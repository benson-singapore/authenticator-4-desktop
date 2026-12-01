'use client';

import { AppVersion } from '@/components/layout/AppVersion';

import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { 
  FolderKanban, 
  Briefcase, 
  User, 
  CreditCard, 
  ShoppingCart,
  Settings,
  FolderCog,
  Lock
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Group } from '@/types';

interface SidebarProps {
  groups: Group[];
  selectedGroup: string;
  onSelectGroup: (group: string) => void;
  onAddGroup: () => void;
  onSettings: () => void;
}

const groupIcons: Record<string, React.ReactNode> = {
  '全部账户': <FolderKanban className="h-4 w-4" />,
  '工作': <Briefcase className="h-4 w-4" />,
  '个人': <User className="h-4 w-4" />,
  '金融': <CreditCard className="h-4 w-4" />,
  '购物': <ShoppingCart className="h-4 w-4" />,
};

export function Sidebar({
  groups,
  selectedGroup,
  onSelectGroup,
  onAddGroup,
  onSettings,
}: SidebarProps) {
  const allGroups = [
    { name: '全部账户', count: groups.reduce((sum, g) => sum + g.count, 0) },
    ...groups,
  ];

  return (
    <div className="w-64 border-r bg-muted/10 flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b">
        <div className="flex items-center gap-2 font-semibold">
          <Lock className="h-5 w-5 text-primary" />
          <span className="text-sm">Auth Manager</span>
        </div>
      </div>

      {/* Groups */}
      <ScrollArea className="flex-1 px-3 py-4">
        <div className="space-y-1">
          <h3 className="mb-2 px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            分组
          </h3>
          
          {allGroups.map((group) => (
            <button
              key={group.name}
              onClick={() => onSelectGroup(group.name)}
              className={cn(
                "w-full flex items-center gap-2 px-2 py-2 text-sm rounded-md transition-colors",
                selectedGroup === group.name
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <span className="flex-shrink-0">
                {groupIcons[group.name] || <FolderKanban className="h-4 w-4" />}
              </span>
              <span className="flex-1 text-left truncate">{group.name}</span>
              <span className={cn(
                "text-xs",
                selectedGroup === group.name ? "opacity-90" : "opacity-60"
              )}>
                {group.count}
              </span>
            </button>
          ))}
        </div>
      </ScrollArea>

      {/* Footer */}
      <div className="p-3 border-t space-y-2">
        <AppVersion />
        <Button 
          onClick={onAddGroup} 
          className="w-full" 
          size="sm"
          variant="outline"
        >
          <FolderCog className="h-4 w-4 mr-2" />
          管理分组
        </Button>
        <Button 
          onClick={onSettings} 
          variant="outline" 
          className="w-full" 
          size="sm"
        >
          <Settings className="h-4 w-4 mr-2" />
          设置
        </Button>
      </div>
    </div>
  );
}

