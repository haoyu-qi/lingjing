'use client';

import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Camera, RefreshCw, ScanText } from 'lucide-react';
import type { OcrEvent } from '@/types';

function formatTime(timestampMs: number) {
  const totalSeconds = Math.floor(timestampMs / 1000);
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function OcrTimelinePanel({ meetingId, meetingCreatedAt }: { meetingId: string; meetingCreatedAt?: string }) {
  const [events, setEvents] = useState<OcrEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [windows, setWindows] = useState<Array<{ id: number; title: string; appName: string }>>([]);
  const [windowId, setWindowId] = useState<number | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [ocrReady, setOcrReady] = useState(false);
  const [modelReady, setModelReady] = useState(false);

  const loadEvents = useCallback(async () => {
    setEvents(await invoke<OcrEvent[]>('get_ocr_events', { meetingId }));
  }, [meetingId]);

  const loadWindows = useCallback(async () => {
    const items = await invoke<Array<{ id: number; title: string; appName: string }>>('list_capturable_windows');
    setWindows(items);
    const preferred = Number(sessionStorage.getItem('lingjing_video_window_id'));
    setWindowId((current) => current && items.some((item) => item.id === current)
      ? current
      : items.some((item) => item.id === preferred) ? preferred : items[0]?.id ?? null);
  }, []);

  useEffect(() => {
    let active = true;
    loadEvents().catch(() => { if (active) setError('无法读取屏幕识别内容'); });
    return () => { active = false; };
  }, [loadEvents]);

  useEffect(() => {
    loadWindows().catch(() => undefined);
    invoke<boolean>('check_local_ocr_status', { endpoint: null }).then(setOcrReady).catch(() => setOcrReady(false));
    invoke<{ unlimitedOcrReady: boolean }>('get_local_model_status').then((status) => setModelReady(status.unlimitedOcrReady)).catch(() => setModelReady(false));
  }, [loadWindows]);

  const captureAndRecognize = async () => {
    if (windowId === null || isCapturing) return;
    setIsCapturing(true);
    setError(null);
    try {
      const capture = await invoke<{ path: string; contentHash: string }>('capture_window', { windowId });
      const text = await invoke<string>('analyze_capture_with_unlimited_ocr', { imagePath: capture.path, endpoint: null });
      const meetingStart = meetingCreatedAt ? new Date(meetingCreatedAt).getTime() : Date.now();
      await invoke('save_ocr_event', {
        input: {
          meeting_id: meetingId,
          timestamp_ms: Math.max(0, Date.now() - meetingStart),
          window_id: String(windowId),
          text,
          regions_json: null,
          confidence: null,
          page_type: 'document',
          screenshot_ref: capture.path,
          engine: '本地 OCR',
          content_hash: capture.contentHash,
        },
      });
      await loadEvents();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setIsCapturing(false);
    }
  };

  return (
    <aside className="w-80 shrink-0 overflow-y-auto border-l border-gray-200 bg-white p-4">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-900">
        <ScanText className="h-4 w-4 text-blue-600" />
        屏幕内容
      </div>
      <div className="mb-4 space-y-2 rounded-lg border border-blue-100 bg-blue-50 p-3">
        <p className={`text-xs ${ocrReady ? 'text-green-700' : 'text-amber-700'}`}>
          {ocrReady ? '本地 OCR 引擎已就绪' : '本地 OCR 引擎不可用，请安装 Windows OCR 语言包或启动 Unlimited-OCR 服务'}
        </p>
        <p className={`text-xs ${modelReady ? 'text-green-700' : 'text-gray-500'}`}>
          Unlimited-OCR 模型：{modelReady ? '已下载' : '下载中或不完整'}
        </p>
        <div className="flex gap-2">
          <select className="min-w-0 flex-1 rounded border border-blue-200 bg-white px-2 py-1 text-xs" value={windowId ?? ''} onChange={(event) => setWindowId(Number(event.target.value))}>
            {windows.map((window) => <option key={window.id} value={window.id}>{window.appName} · {window.title}</option>)}
          </select>
          <button onClick={loadWindows} className="rounded border border-blue-200 bg-white p-1.5" title="刷新窗口列表">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
        <button onClick={captureAndRecognize} disabled={windowId === null || isCapturing || !ocrReady} className="flex w-full items-center justify-center gap-2 rounded bg-blue-600 px-3 py-2 text-xs font-medium text-white disabled:bg-gray-400">
          <Camera className="h-3.5 w-3.5" />
          {isCapturing ? '识别中...' : '截取并识别当前窗口'}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!error && events.length === 0 && <p className="rounded-lg bg-gray-50 p-3 text-sm leading-6 text-gray-500">暂无屏幕识别内容。选择会议窗口后，即可识别关键页面与文字。</p>}
      <div className="space-y-3">
        {events.map((event) => (
          <article key={event.id} className="rounded-lg border border-gray-100 p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between text-xs text-gray-500">
              <span>{formatTime(event.timestamp_ms)}</span>
              <span>{event.engine} · {event.page_type}</span>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-6 text-gray-800">{event.text}</p>
            {event.confidence !== null && event.confidence !== undefined && <p className="mt-2 text-xs text-gray-400">置信度 {Math.round(event.confidence * 100)}%</p>}
          </article>
        ))}
      </div>
    </aside>
  );
}
