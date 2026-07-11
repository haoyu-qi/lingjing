'use client';

import { CheckCircle2, CircleDot, Compass, Flag, Lightbulb, ListChecks } from 'lucide-react';
import type { Summary } from '@/types';

function sections(summary: Summary) {
  return Object.entries(summary)
    .filter(([, section]) => section && Array.isArray(section.blocks))
    .map(([key, section]) => ({
      key,
      title: section.title || key.replace(/_/g, ' '),
      items: section.blocks.map((block) => block.content).filter(Boolean).slice(0, 6),
    }))
    .filter((section) => section.items.length > 0);
}

const palette = [
  { border: 'border-cyan-300/25', glow: 'shadow-cyan-500/5', label: 'text-cyan-300', dot: 'bg-cyan-300' },
  { border: 'border-indigo-300/25', glow: 'shadow-indigo-500/5', label: 'text-indigo-300', dot: 'bg-indigo-300' },
  { border: 'border-violet-300/25', glow: 'shadow-violet-500/5', label: 'text-violet-300', dot: 'bg-violet-300' },
  { border: 'border-emerald-300/25', glow: 'shadow-emerald-500/5', label: 'text-emerald-300', dot: 'bg-emerald-300' },
];

export function SummaryMindMap({ summary, title }: { summary: Summary; title: string }) {
  const nodes = sections(summary);
  const left = nodes.filter((_, index) => index % 2 === 0);
  const right = nodes.filter((_, index) => index % 2 === 1);

  const Branch = ({ node, index, side }: { node: ReturnType<typeof sections>[number]; index: number; side: 'left' | 'right' }) => {
    const color = palette[index % palette.length];
    return (
      <div className={`relative rounded-2xl border ${color.border} bg-white p-4 shadow-sm ${side === 'left' ? 'text-right' : 'text-left'}`}>
        <span className={`mb-2 inline-flex rounded-full bg-slate-950 px-2.5 py-1 text-[10px] font-bold tracking-[0.16em] ${color.label}`}>{String(index + 1).padStart(2, '0')}</span>
        <h3 className="text-sm font-bold text-slate-900">{node.title}</h3>
        <div className={`mt-2 space-y-1.5 ${side === 'left' ? 'items-end' : 'items-start'}`}>
          {node.items.slice(0, 4).map((item, itemIndex) => <p key={itemIndex} className="text-xs leading-5 text-slate-500">{item}</p>)}
        </div>
        <span className={`absolute top-1/2 h-px w-6 bg-gradient-to-r from-blue-300 to-indigo-300 ${side === 'left' ? '-right-6' : '-left-6'}`} />
      </div>
    );
  };

  return (
    <div className="min-h-full bg-[radial-gradient(circle_at_center,_rgba(59,130,246,0.10),_transparent_34%),linear-gradient(#f8fbff,#f4f6fb)] p-7">
      <div className="grid min-h-[520px] grid-cols-[1fr_180px_1fr] items-center gap-6">
        <div className="space-y-5">{left.map((node, index) => <Branch key={node.key} node={node} index={index * 2} side="left" />)}</div>
        <div className="relative flex flex-col items-center justify-center rounded-[2rem] border border-cyan-300/40 bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 px-5 py-8 text-center text-white shadow-[0_24px_70px_rgba(30,64,175,0.28)]">
          <Compass className="mb-4 h-7 w-7 text-cyan-300" />
          <span className="text-[10px] font-semibold tracking-[0.24em] text-cyan-300">MEETING MAP</span>
          <h2 className="mt-3 text-lg font-bold leading-7">{title}</h2>
          <p className="mt-3 text-xs text-blue-200">{nodes.length} 个主题 · 本地生成</p>
        </div>
        <div className="space-y-5">{right.map((node, index) => <Branch key={node.key} node={node} index={index * 2 + 1} side="right" />)}</div>
      </div>
    </div>
  );
}

export function SummaryInfoCards({ summary, title, date }: { summary: Summary; title: string; date: string }) {
  const items = sections(summary);
  const icons = [Lightbulb, ListChecks, CheckCircle2, Flag, CircleDot];

  return (
    <div className="min-h-full bg-[#0e1220] p-7 text-slate-100">
      <header className="mb-7 flex items-end justify-between border-b border-white/10 pb-5">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.28em] text-cyan-300">LINGJING · MEETING INTELLIGENCE</p>
          <h2 className="mt-2 max-w-2xl text-2xl font-black tracking-tight">{title}</h2>
        </div>
        <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-400">{new Date(date).toLocaleDateString('zh-CN')}</div>
      </header>
      <div className="grid grid-cols-12 gap-4">
        {items.map((section, index) => {
          const Icon = icons[index % icons.length];
          const color = palette[index % palette.length];
          const span = index === 0 ? 'col-span-7 row-span-2' : index === 1 ? 'col-span-5' : index % 3 === 0 ? 'col-span-7' : 'col-span-5';
          return (
            <article key={section.key} className={`group relative ${span} overflow-hidden rounded-2xl border ${color.border} bg-[#171d2d] p-5 shadow-xl ${color.glow} transition-transform hover:-translate-y-0.5`}>
              <span className="pointer-events-none absolute -bottom-6 right-2 text-8xl font-black text-white/[0.035]">{String(index + 1).padStart(2, '0')}</span>
              <div className="relative z-10">
                <div className="mb-4 flex items-center justify-between">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl border ${color.border} bg-white/5 ${color.label}`}><Icon className="h-4 w-4" /></span>
                  <span className={`rounded-full border ${color.border} bg-white/[0.03] px-2.5 py-1 text-[10px] font-semibold ${color.label}`}>{section.items.length} 条信息</span>
                </div>
                <h3 className="text-base font-bold text-white">{section.title}</h3>
                <ul className="mt-3 space-y-2.5">
                  {section.items.map((item, itemIndex) => <li key={itemIndex} className="flex gap-2.5 text-xs leading-5 text-slate-400"><span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${color.dot}`} />{item}</li>)}
                </ul>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
