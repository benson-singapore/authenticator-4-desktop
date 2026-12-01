'use client';

import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/tauri';

export function AppVersion() {
  const [version, setVersion] = useState<string>();
  const [tag, setTag] = useState<string>();
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    invoke<string>('get_app_version').then(value => {
      if (active) setVersion(value);
    }).catch(() => {});
    invoke<{ tag: string | null }>('get_release_update').then(update => {
      if (active) setTag(update.tag ?? undefined);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  if (!version) return null;
  return (
    <div className="text-center text-xs text-muted-foreground">
      <button
        type="button"
        disabled={!tag}
        className="inline-flex items-center gap-2 rounded px-2 py-1 enabled:hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={tag ? `当前版本 ${version}，发现新版本 ${tag}，打开下载页（系统浏览器）` : `当前版本 ${version}`}
        title={tag ? `新版本 ${tag}，点击下载` : `当前版本 ${version}`}
        onClick={() => {
          setError('');
          invoke('open_release_update').catch(() => setError('无法打开下载页，请重试'));
        }}
      >
        v{version}
        {tag && <><span aria-hidden="true" className="h-2 w-2 rounded-full bg-destructive" /><span className="sr-only">有新版本 {tag}</span></>}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
