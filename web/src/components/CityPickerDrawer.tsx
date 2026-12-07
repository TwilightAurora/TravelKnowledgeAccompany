import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, MapPin, Search, X } from 'lucide-react';
import type { IndexDestinationSummary } from '../types';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';

interface CityPickerDrawerProps {
  open: boolean;
  destinations: IndexDestinationSummary[];
  activeSlug: string;
  recentSlugs: string[];
  onSelectCity: (slug: string) => void;
  onClose: () => void;
}

export const CityPickerDrawer: React.FC<CityPickerDrawerProps> = ({
  open,
  destinations,
  activeSlug,
  recentSlugs,
  onSelectCity,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { shouldRender, isVisible } = useAnimatedPresence(open, 280);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedProvince('all');
    }
  }, [open]);

  const provinces = useMemo(() => {
    const map = new Map<string, number>();
    destinations.forEach((d) => {
      map.set(d.province, (map.get(d.province) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [destinations]);

  const recentDestinations = useMemo(() => {
    const bySlug = new Map(destinations.map((d) => [d.slug, d]));
    return recentSlugs
      .map((s) => bySlug.get(s))
      .filter((d): d is IndexDestinationSummary => Boolean(d));
  }, [destinations, recentSlugs]);

  const filteredGrouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = destinations.filter((d) => {
      if (selectedProvince !== 'all' && d.province !== selectedProvince) return false;
      if (!q) return true;
      const hay = `${d.name} ${d.province} ${d.slug} ${d.tagline}`.toLowerCase();
      return hay.includes(q);
    });

    const groups = new Map<string, IndexDestinationSummary[]>();
    list.forEach((d) => {
      const arr = groups.get(d.province) || [];
      arr.push(d);
      groups.set(d.province, arr);
    });
    return Array.from(groups.entries());
  }, [destinations, query, selectedProvince]);

  if (!shouldRender) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/45 min-[680px]:items-stretch min-[680px]:justify-end min-[680px]:bg-black/25 backdrop-blur-[1px] transition-opacity duration-250 ease-out ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="切换旅游目的地"
        className={`flex w-full max-h-[86dvh] flex-col overflow-hidden rounded-t-3xl border-t border-[#DFD6C5] bg-[#FAF7F0] shadow-2xl will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] min-[680px]:h-dvh min-[680px]:max-h-none min-[680px]:w-[420px] min-[680px]:max-w-[52vw] min-[680px]:rounded-none min-[680px]:border-t-0 min-[680px]:border-l ${
          isVisible
            ? 'translate-y-0 min-[680px]:translate-x-0'
            : 'translate-y-full min-[680px]:translate-y-0 min-[680px]:translate-x-full'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab bar */}
        <div className="min-[680px]:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span className="h-1 w-10 rounded-full bg-[#D6CBB8]" />
        </div>

        {/* Sticky Header + Search */}
        <div className="shrink-0 border-b border-[#E5DCCA] bg-[#FAF7F0] px-5 pt-2.5 pb-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif-editorial text-xl font-bold text-[#17201C]">
                切换目的地
              </h2>
              <p className="text-xs text-[#6A756E]">
                当前已收录 {destinations.length} 座城市 · 支持按城名或省份秒搜
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAE2D3] text-[#46514B] hover:bg-[#DFD6C5]"
              aria-label="关闭城市选择"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6A756E]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="输入城市名、省份或特色关键词..."
              className="w-full rounded-xl border border-[#DED4C1] bg-white py-2.5 pl-9 pr-8 text-base text-[#1E2421] placeholder:text-[#8B948E] focus:border-[#1B4D3E] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6A756E]"
                aria-label="清空筛选"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Province quick filter strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedProvince('all')}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                selectedProvince === 'all'
                  ? 'bg-[#17201C] text-white'
                  : 'bg-white border border-[#DED4C1] text-[#46514B]'
              }`}
            >
              全部省份 ({destinations.length})
            </button>
            {provinces.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => setSelectedProvince(p.name)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                  selectedProvince === p.name
                    ? 'bg-[#17201C] text-white'
                    : 'bg-white border border-[#DED4C1] text-[#46514B]'
                }`}
              >
                {p.name} ({p.count})
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable City List */}
        <div className="flex-1 overflow-y-auto overscroll-contain thin-scrollbar p-5 pb-safe space-y-5">
          {/* Recently Visited Row */}
          {!query && selectedProvince === 'all' && recentDestinations.length > 0 && (
            <section>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#546059]">
                <Clock className="h-3.5 w-3.5 text-[#8A4B08]" />
                <span>最近浏览</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentDestinations.map((dest) => {
                  const active = dest.slug === activeSlug;
                  return (
                    <button
                      key={dest.slug}
                      type="button"
                      onClick={() => {
                        onSelectCity(dest.slug);
                        onClose();
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-[#1B4D3E] text-white'
                          : 'border border-[#D8CEBC] bg-white text-[#17201C] hover:border-[#1B4D3E]'
                      }`}
                    >
                      <MapPin className="h-3 w-3" />
                      <span>{dest.name}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Province-Grouped City Cards */}
          {filteredGrouped.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6CBB8] bg-white/60 p-8 text-center text-sm text-[#6A756E]">
              没有匹配的城市。你可以随时通过 `generate-destination` Skill 为新城市生成行前资料包。
            </div>
          ) : (
            filteredGrouped.map(([province, list]) => (
              <section key={province} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-bold tracking-wide text-[#546059]">
                    {province}
                  </h3>
                  <span className="text-[11px] text-[#8B948E]">{list.length} 城</span>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {list.map((dest) => {
                    const active = dest.slug === activeSlug;
                    return (
                      <button
                        key={dest.slug}
                        type="button"
                        onClick={() => {
                          onSelectCity(dest.slug);
                          onClose();
                        }}
                        className={`w-full rounded-2xl border p-3.5 text-left transition ${
                          active
                            ? 'border-[#1B4D3E] bg-[#1B4D3E] text-white shadow-xs'
                            : 'border-[#E2D9C8] bg-white text-[#17201C] hover:border-[#1B4D3E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-serif-editorial text-base font-bold">
                              {dest.name}
                            </span>
                            {active && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold">
                                <Check className="h-3 w-3" />
                                当前
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[11px] ${
                              active ? 'text-emerald-100' : 'text-[#6A756E]'
                            }`}
                          >
                            {dest.spot_count} 景区 · {dest.card_count} 篇
                          </span>
                        </div>
                        <p
                          className={`mt-1 line-clamp-1 text-xs ${
                            active ? 'text-emerald-50/90' : 'text-[#546059]'
                          }`}
                        >
                          {dest.tagline}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
