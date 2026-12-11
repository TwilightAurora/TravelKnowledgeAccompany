import React from 'react';
import { ChevronRight, History } from 'lucide-react';
import type { NameEvolutionItem } from '../types';

interface NameEvolutionTimelineProps {
  cityName: string;
  items: NameEvolutionItem[];
  toponymyCardCount?: number;
  onExploreToponymy?: () => void;
}

export const NameEvolutionTimeline: React.FC<NameEvolutionTimelineProps> = ({
  cityName,
  items,
  toponymyCardCount,
  onExploreToponymy,
}) => {
  if (!items || items.length === 0) return null;

  return (
    <section
      aria-label={`${cityName}古今地名演变时间轴`}
      className="rounded-2xl border border-[#DED4C1] bg-white p-4 @lg:p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <History className="h-5 w-5 shrink-0 text-[#8A4B08]" />
          <h2 className="font-serif-editorial text-lg sm:text-xl font-bold text-[#17201C]">
            {cityName} · 古今地名演变轴
          </h2>
        </div>

        {onExploreToponymy && (
          <button
            type="button"
            onClick={onExploreToponymy}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1B4D3E]/10 px-3 py-1 text-xs font-semibold text-[#1B4D3E] transition hover:bg-[#1B4D3E] hover:text-white"
          >
            <span>
              深读地名由来
              {typeof toponymyCardCount === 'number' && toponymyCardCount > 0
                ? ` (${toponymyCardCount}篇)`
                : ''}
            </span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Compact Horizontal Chain Preview */}
      <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
        {items.map((item, idx) => (
          <React.Fragment key={`${item.period}-${item.name}-${idx}`}>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 font-semibold ${
                idx === items.length - 1
                  ? 'bg-[#1B4D3E] text-white'
                  : 'bg-[#FAF5EA] border border-[#E5D7BB] text-[#5B3B16]'
              }`}
            >
              {item.name}
            </span>
            {idx < items.length - 1 && (
              <span className="shrink-0 text-[#A79B88]" aria-hidden="true">
                →
              </span>
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Detailed Chronological Nodes */}
      <ol className="mt-3.5 grid grid-cols-1 @lg:grid-cols-2 gap-2.5">
        {items.map((item, idx) => {
          const isCurrent = idx === items.length - 1;
          return (
            <li
              key={`${item.period}-${idx}`}
              className={`relative flex gap-3 rounded-xl border p-3 transition ${
                isCurrent
                  ? 'border-[#1B4D3E]/35 bg-[#F4F8F6]'
                  : 'border-[#EAE1D0] bg-[#FAF7F0]/80'
              }`}
            >
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  isCurrent
                    ? 'bg-[#1B4D3E] text-white'
                    : 'bg-[#E8DFCE] text-[#5B4B36]'
                }`}
              >
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-serif-editorial text-[15px] font-bold text-[#17201C]">
                    {item.name}
                  </span>
                  <span className="rounded bg-white/80 px-1.5 py-0.5 text-[11px] font-medium text-[#6A5A42] border border-[#E5DCCA]">
                    {item.period}
                  </span>
                </div>
                <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-[#3F4A44]">
                  {item.note}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
};
