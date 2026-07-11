'use client';

import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { ArrowRight, Check, Laptop, Mic2, MonitorUp, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type RecordingMode = 'local' | 'video';
type CapturableWindow = { id: number; title: string; appName: string; width?: number; height?: number };

export function RecordingModeDialog({ open, onOpenChange, onConfirm }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (mode: RecordingMode, window?: CapturableWindow) => void;
}) {
  const [mode, setMode] = useState<RecordingMode | null>(null);
  const [windows, setWindows] = useState<CapturableWindow[]>([]);
  const [windowId, setWindowId] = useState<number | null>(null);
  const [loadingWindows, setLoadingWindows] = useState(false);

  const loadWindows = async () => {
    setLoadingWindows(true);
    try {
      const items = await invoke<CapturableWindow[]>('list_capturable_windows');
      setWindows(items);
      setWindowId((current) => current && items.some((item) => item.id === current) ? current : items[0]?.id ?? null);
    } finally {
      setLoadingWindows(false);
    }
  };

  useEffect(() => {
    if (open) {
      setMode(null);
      setWindowId(null);
    }
  }, [open]);

  useEffect(() => {
    if (open && mode === 'video') void loadWindows();
  }, [open, mode]);

  const selectedWindow = windows.find((window) => window.id === windowId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl overflow-hidden border-blue-100 bg-white p-0 shadow-[0_28px_90px_rgba(15,45,100,0.24)]">
        <div className="border-b border-blue-100 bg-[radial-gradient(circle_at_top_right,_rgba(34,211,238,0.16),_transparent_42%),linear-gradient(135deg,#f8fbff,#eef4ff)] px-7 py-6">
          <DialogHeader>
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-200 bg-white text-blue-700 shadow-sm"><Sparkles className="h-5 w-5" /></div>
            <DialogTitle className="text-2xl font-bold tracking-tight text-slate-950">准备记录哪种会议？</DialogTitle>
            <DialogDescription className="text-sm leading-6 text-slate-600">灵境只采集你明确授权的音频和窗口，所有识别均在本机完成。</DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-5 px-7 py-6">
          <div className="grid grid-cols-2 gap-4">
            <button onClick={() => setMode('local')} className={`group relative rounded-2xl border p-5 text-left transition-all ${mode === 'local' ? 'border-cyan-400 bg-cyan-50/70 shadow-[0_12px_32px_rgba(6,182,212,0.13)]' : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/40'}`}>
              {mode === 'local' && <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-blue-700 text-white"><Check className="h-3.5 w-3.5" /></span>}
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950 text-cyan-300"><Mic2 className="h-5 w-5" /></span>
              <strong className="block text-base text-slate-950">本地会议录音</strong>
              <span className="mt-2 block text-xs leading-5 text-slate-500">面对面会议、访谈或个人记录，仅采集麦克风和系统音频。</span>
            </button>

            <button onClick={() => setMode('video')} className={`group relative rounded-2xl border p-5 text-left transition-all ${mode === 'video' ? 'border-indigo-400 bg-indigo-50/70 shadow-[0_12px_32px_rgba(79,70,229,0.13)]' : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40'}`}>
              {mode === 'video' && <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-700 text-white"><Check className="h-3.5 w-3.5" /></span>}
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-950 text-indigo-200"><MonitorUp className="h-5 w-5" /></span>
              <strong className="block text-base text-slate-950">视频会议录音</strong>
              <span className="mt-2 block text-xs leading-5 text-slate-500">腾讯会议、飞书、钉钉、Zoom 等，额外选择一个窗口用于本地 OCR。</span>
            </button>
          </div>

          {mode === 'video' && (
            <div className="animate-fade-in space-y-3 rounded-2xl border border-indigo-100 bg-slate-950 p-4 text-white">
              <div className="flex items-center justify-between">
                <div><p className="text-sm font-semibold">选择会议窗口</p><p className="mt-1 text-xs text-slate-400">仅授权所选窗口，窗口切换后可重新选择。</p></div>
                <Button variant="ghost" size="icon" onClick={loadWindows} className="text-cyan-300 hover:bg-white/10 hover:text-white" title="刷新窗口列表"><RefreshCw className={loadingWindows ? 'animate-spin' : ''} /></Button>
              </div>
              <select value={windowId ?? ''} onChange={(event) => setWindowId(Number(event.target.value))} className="h-11 w-full rounded-xl border border-white/15 bg-white/10 px-3 text-sm text-white outline-none focus:border-cyan-400">
                {windows.length === 0 && <option value="" className="text-slate-900">未发现可采集窗口</option>}
                {windows.map((window) => <option key={window.id} value={window.id} className="text-slate-900">{window.appName} · {window.title}</option>)}
              </select>
              <div className="flex items-start gap-2 rounded-xl border border-cyan-300/15 bg-cyan-300/5 px-3 py-2.5 text-xs leading-5 text-cyan-100"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" /><span>授权后灵境可截取该窗口用于 OCR；不会录制其他窗口，也不会上传截图。</span></div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2 text-xs text-slate-500"><Laptop className="h-4 w-4 text-blue-600" /> 本地处理 · 随时可停止</div>
            <Button disabled={!mode || (mode === 'video' && !selectedWindow)} onClick={() => mode && onConfirm(mode, selectedWindow)} className="min-w-36">开始记录 <ArrowRight className="h-4 w-4" /></Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
