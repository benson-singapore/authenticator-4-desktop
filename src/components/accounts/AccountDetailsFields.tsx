'use client';
import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export const COLOR_OPTIONS = [
  { value: '#3B82F6', label: '蓝色' }, { value: '#EF4444', label: '红色' },
  { value: '#22C55E', label: '绿色' }, { value: '#F59E0B', label: '橙色' },
  { value: '#A855F7', label: '紫色' }, { value: '#EAB308', label: '黄色' },
];
export interface AccountDetails { name: string; issuer: string; group: string; colorTag: string }
export function AccountDetailsFields({ id, value, onChange, groups, nameRef }: {
  id: string; value: AccountDetails; onChange: (patch: Partial<AccountDetails>) => void;
  groups: string[]; nameRef?: React.Ref<HTMLInputElement>;
}) {
  const options = Array.from(new Set([...groups, value.group || '默认'].filter(group => group.trim())));
  return <>
    <div className="flex flex-col gap-2">
      <Label htmlFor={id + '-name'}>账户名称 *</Label>
      <Input ref={nameRef} id={id + '-name'} value={value.name} required autoFocus={id === 'edit'} placeholder="例如：个人邮箱"
        onChange={event => onChange({ name: event.target.value })} />
    </div>
    <div className="flex flex-col gap-2">
      <Label htmlFor={id + '-issuer'}>发行方（可选）</Label>
      <Input id={id + '-issuer'} value={value.issuer} placeholder="例如：Google" onChange={event => onChange({ issuer: event.target.value })} />
    </div>
    <div className="flex flex-col gap-2">
      <Label htmlFor={id + '-group'}>分组</Label>
      <Select value={value.group || '默认'} onValueChange={group => onChange({ group })}>
        <SelectTrigger id={id + '-group'}><SelectValue placeholder="选择分组" /></SelectTrigger>
        <SelectContent><SelectGroup>{options.map(group => <SelectItem key={group} value={group}>{group}</SelectItem>)}</SelectGroup></SelectContent>
      </Select>
    </div>
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium mb-2">颜色标签</legend>
      <div className="flex gap-2">{COLOR_OPTIONS.map(color => <button key={color.value} type="button"
        aria-label={color.label} aria-pressed={value.colorTag === color.value} title={color.label}
        onClick={() => onChange({ colorTag: color.value })}
        className={cn('size-8 rounded-md border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          value.colorTag === color.value ? 'border-primary ring-2 ring-primary ring-offset-2' : 'border-transparent')}
        style={{ backgroundColor: color.value }} />)}</div>
    </fieldset>
  </>;
}
