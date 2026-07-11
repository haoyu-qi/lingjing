'use client';

import { useEffect } from 'react';
import { listen } from '@tauri-apps/api/event';
import { toast } from 'sonner';

type Progress = { model: string; file: string; downloaded: number; total?: number | null };

export function LocalModelDownloadStatus() {
  useEffect(() => {
    const unlisteners = [
      listen<Progress>('local-model-download-progress', ({ payload }) => {
        const percent = payload.total ? Math.min(100, Math.round(payload.downloaded / payload.total * 100)) : null;
        toast.loading(`${payload.model} 本地模型下载中`, {
          id: `local-model-${payload.model}`,
          description: `${payload.file}${percent === null ? '' : ` · ${percent}%`}`,
          duration: Infinity,
        });
      }),
      listen<string>('local-model-download-error', ({ payload }) => {
        toast.error('本地模型下载失败，将在下次启动继续', { description: payload, duration: 10000 });
      }),
      listen('local-model-download-complete', () => {
        toast.dismiss('local-model-Fun-ASR');
        toast.dismiss('local-model-Unlimited-OCR');
        toast.success('Fun-ASR 与 Unlimited-OCR 本地模型已就绪');
      }),
    ];
    return () => { unlisteners.forEach((promise) => promise.then((unlisten) => unlisten())); };
  }, []);

  return null;
}
