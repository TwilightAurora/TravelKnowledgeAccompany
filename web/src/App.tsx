import { useEffect, useMemo, useState } from 'react';
import {
  Backpack,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Menu,
  Navigation,
  Search,
  Sparkles,
  Train,
  WifiOff,
} from 'lucide-react';
import type {
  BacklinkItem,
  CityDimension,
  DestinationBundle,
  EntityType,
  IndexBundle,
  KBBundle,
  KBEntity,
  KnowledgeCard,
  SceneTag,
} from './types';
import {
  DIMENSION_META,
  ENTITY_TYPE_META,
  SCENE_META,
  haversineKm,
  stripEntityMarkup,
} from './utils';
import { BrandMasthead } from './components/BrandMasthead';
import { CityPickerDrawer } from './components/CityPickerDrawer';
import { EntitySheet } from './components/EntitySheet';
import { KnowledgeCardView } from './components/KnowledgeCardView';
import { MyBagDrawer, type SavedCardRef } from './components/MyBagDrawer';
import { NameEvolutionTimeline } from './components/NameEvolutionTimeline';
import { NavigationDrawer, type MainTab } from './components/NavigationDrawer';
import { SearchModal } from './components/SearchModal';
import { SpotDetailView } from './components/SpotDetailView';

const READ_STORAGE_KEY = 'travel_accompany_read_v1';
const FAV_STORAGE_KEY = 'travel_accompany_fav_v1';
const RECENT_CITIES_KEY = 'travel_accompany_recent_cities_v1';

function loadSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
}

function loadList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [indexData, setIndexData] = useState<IndexBundle | null>(null);
  const [kbData, setKbData] = useState<KBBundle | null>(null);
  const [destBundles, setDestBundles] = useState<Record<string, DestinationBundle>>({});
  const [activeSlug, setActiveSlug] = useState<string>('');
  const [recentSlugs, setRecentSlugs] = useState<string[]>(() => loadList(RECENT_CITIES_KEY));
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);

  const [activeTab, setActiveTab] = useState<MainTab>('pre_trip');
  const [activeDimension, setActiveDimension] = useState<CityDimension>('poetry');
  const [activeSpotSlug, setActiveSpotSlug] = useState<string>('');
  const [sceneFilter, setSceneFilter] = useState<SceneTag | 'all'>('all');

  // Drawers & Modals
  const [navDrawerOpen, setNavDrawerOpen] = useState<boolean>(false);
  const [cityPickerOpen, setCityPickerOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [bagOpen, setBagOpen] = useState<boolean>(false);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);

  // KB filters
  const [kbTypeFilter, setKbTypeFilter] = useState<EntityType | 'all'>('all');
  const [kbCrossCityOnly, setKbCrossCityOnly] = useState<boolean>(false);

  // Location & mock GPS for "near me"
  const [userGeo, setUserGeo] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [geoStatus, setGeoStatus] = useState<string>('');

  // Personal state
  const [readIds, setReadIds] = useState<Set<string>>(() => loadSet(READ_STORAGE_KEY));
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => loadSet(FAV_STORAGE_KEY));

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        setLoading(true);
        const [idxRes, kbRes] = await Promise.all([
          fetch(`${import.meta.env.BASE_URL}data/index.json`),
          fetch(`${import.meta.env.BASE_URL}data/kb.json`),
        ]);
        if (!idxRes.ok || !kbRes.ok) {
          throw new Error('数据包尚未编译，请先运行 python3 scripts/build_web_data.py');
        }
        const idxJson: IndexBundle = await idxRes.json();
        const kbJson: KBBundle = await kbRes.json();
        if (cancelled) return;
        setIndexData(idxJson);
        setKbData(kbJson);
        if (idxJson.destinations.length > 0) {
          const initialSlug = idxJson.destinations[0].slug;
          setActiveSlug(initialSlug);
          setRecentSlugs((prev) => {
            const next = [initialSlug, ...prev.filter((s) => s !== initialSlug)].slice(0, 6);
            localStorage.setItem(RECENT_CITIES_KEY, JSON.stringify(next));
            return next;
          });
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : '数据加载失败');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeSlug || destBundles[activeSlug]) {
      const existing = destBundles[activeSlug];
      if (existing && existing.spot_guides.length > 0) {
        if (!existing.spot_guides.some((s) => s.spot_slug === activeSpotSlug)) {
          setActiveSpotSlug(existing.spot_guides[0].spot_slug);
        }
      }
      return;
    }
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}data/destinations/${activeSlug}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`无法加载目的地 ${activeSlug}`);
        return res.json();
      })
      .then((bundle: DestinationBundle) => {
        if (cancelled) return;
        setDestBundles((prev) => ({ ...prev, [activeSlug]: bundle }));
        if (bundle.spot_guides.length > 0) {
          setActiveSpotSlug(bundle.spot_guides[0].spot_slug);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : '加载目的地失败');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeSlug, destBundles, activeSpotSlug]);

  // Background preload destinations for offline switching & bag favorites
  useEffect(() => {
    if (!indexData) return;
    indexData.destinations.forEach((d) => {
      if (!destBundles[d.slug]) {
        fetch(`${import.meta.env.BASE_URL}data/destinations/${d.slug}.json`)
          .then((r) => (r.ok ? r.json() : null))
          .then((bundle: DestinationBundle | null) => {
            if (bundle) {
              setDestBundles((prev) =>
                prev[d.slug] ? prev : { ...prev, [d.slug]: bundle }
              );
            }
          })
          .catch(() => undefined);
      }
    });
  }, [indexData, destBundles]);

  const scrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentBundle = destBundles[activeSlug] || null;

  const entitiesMap: Record<string, KBEntity> = useMemo(() => {
    return {
      ...(currentBundle?.referenced_entities || {}),
      ...(kbData?.entities_map || {}),
    };
  }, [kbData, currentBundle]);

  const toggleRead = (cardId: string) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(Array.from(next)));
      return next;
    });
  };

  const toggleFavorite = (cardId: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(Array.from(next)));
      return next;
    });
  };

  const requestRealGeo = () => {
    if (!('geolocation' in navigator)) {
      setGeoStatus('当前浏览器不支持定位，可点“模拟定位”体验');
      return;
    }
    setGeoStatus('正在获取手机定位...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserGeo({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: '实时 GPS 定位',
        });
        setGeoStatus('已按实时距离排序');
      },
      () => {
        setGeoStatus('定位权限未开启，可点“模拟定位”体验距离排序');
      },
      { timeout: 6000 }
    );
  };

  const activateMockGeo = () => {
    if (!currentBundle) return;
    const anchor = currentBundle.spot_guides[0]?.geo || currentBundle.manifest.center_geo;
    setUserGeo({
      lat: anchor.lat + 0.008,
      lng: anchor.lng - 0.006,
      label: `模拟身处 ${currentBundle.manifest.name} 景区周边`,
    });
    setGeoStatus(`已模拟身处 ${currentBundle.manifest.name}`);
  };

  const currentCityCards = useMemo(() => {
    if (!currentBundle) return [];
    const list: Array<{
      card: KnowledgeCard;
      sectionTitle: string;
      tab: MainTab;
      sectionSlug: string;
    }> = [];
    currentBundle.manifest.in_transit_cards.forEach((c) =>
      list.push({ card: c, sectionTitle: '在途车窗看点', tab: 'pre_trip', sectionSlug: 'in_transit' })
    );
    currentBundle.city_modules.forEach((m) =>
      m.cards.forEach((c) =>
        list.push({ card: c, sectionTitle: m.title, tab: 'city', sectionSlug: m.dimension })
      )
    );
    currentBundle.spot_guides.forEach((s) =>
      s.cards.forEach((c) =>
        list.push({ card: c, sectionTitle: s.name, tab: 'spots', sectionSlug: s.spot_slug })
      )
    );
    return list;
  }, [currentBundle]);

  const savedFavoriteItems: SavedCardRef[] = useMemo(() => {
    const res: SavedCardRef[] = [];
    Object.values(destBundles).forEach((b) => {
      const pushIfFav = (card: KnowledgeCard, sectionTitle: string) => {
        if (favoriteIds.has(card.id)) {
          res.push({
            destSlug: b.manifest.slug,
            destName: b.manifest.name,
            sectionTitle,
            card,
          });
        }
      };
      b.manifest.in_transit_cards.forEach((c) => pushIfFav(c, '在途车窗'));
      b.city_modules.forEach((m) => m.cards.forEach((c) => pushIfFav(c, m.title)));
      b.spot_guides.forEach((s) => s.cards.forEach((c) => pushIfFav(c, s.name)));
    });
    return res;
  }, [destBundles, favoriteIds]);

  const sortedSpots = useMemo(() => {
    if (!currentBundle) return [];
    const withDist = currentBundle.spot_guides.map((s) => ({
      spot: s,
      distanceKm: userGeo
        ? haversineKm(userGeo.lat, userGeo.lng, s.geo.lat, s.geo.lng)
        : null,
    }));
    if (userGeo) {
      withDist.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }
    return withDist;
  }, [currentBundle, userGeo]);

  const activeSpotEntry = useMemo(() => {
    return (
      sortedSpots.find((x) => x.spot.spot_slug === activeSpotSlug) ||
      sortedSpots[0] ||
      null
    );
  }, [sortedSpots, activeSpotSlug]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { matchedCards: [], matchedEntities: [] };
    const matchedCards = currentCityCards.filter(({ card, sectionTitle }) => {
      const hay = `${card.title} ${card.hook} ${stripEntityMarkup(
        card.body_md
      )} ${sectionTitle}`.toLowerCase();
      return hay.includes(q);
    });
    const matchedEntities = Object.values(entitiesMap).filter((e) => {
      const hay = `${e.name} ${e.aliases.join(' ')} ${e.one_liner} ${e.poem_text}`.toLowerCase();
      return hay.includes(q);
    });
    return { matchedCards, matchedEntities };
  }, [searchQuery, currentCityCards, entitiesMap]);

  const filteredKbEntities = useMemo(() => {
    if (!kbData) return [];
    const crossSet = new Set(kbData.cross_city_ids);
    return Object.values(kbData.entities_map).filter((ent) => {
      if (kbTypeFilter !== 'all' && ent.type !== kbTypeFilter) return false;
      if (kbCrossCityOnly && !crossSet.has(ent.id)) return false;
      return true;
    });
  }, [kbData, kbTypeFilter, kbCrossCityOnly]);

  const handleSelectCity = (slug: string) => {
    setActiveSlug(slug);
    setUserGeo(null);
    setGeoStatus('');
    setRecentSlugs((prev) => {
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 6);
      localStorage.setItem(RECENT_CITIES_KEY, JSON.stringify(next));
      return next;
    });
    scrollTop();
  };

  const handleJumpToBacklink = (bl: BacklinkItem) => {
    setSelectedEntityId(null);
    handleSelectCity(bl.dest_slug);
    if (bl.scope === 'transit') {
      setActiveTab('pre_trip');
    } else if (bl.scope === 'city') {
      setActiveTab('city');
      setActiveDimension(bl.section_slug as CityDimension);
    } else {
      setActiveTab('spots');
      setActiveSpotSlug(bl.section_slug);
    }
    window.setTimeout(scrollTop, 50);
  };

  const jumpToCardById = (destSlug: string, cardId: string) => {
    handleSelectCity(destSlug);
    const targetBundle = destBundles[destSlug];
    if (targetBundle) {
      const dimMatch = targetBundle.city_modules.find((m) =>
        m.cards.some((c) => c.id === cardId)
      );
      const spotMatch = targetBundle.spot_guides.find((s) =>
        s.cards.some((c) => c.id === cardId)
      );
      if (dimMatch) {
        setActiveTab('city');
        setActiveDimension(dimMatch.dimension);
      } else if (spotMatch) {
        setActiveTab('spots');
        setActiveSpotSlug(spotMatch.spot_slug);
      } else {
        setActiveTab('pre_trip');
      }
      window.setTimeout(() => {
        const el = document.getElementById(`card-${cardId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F7F4EE]">
        <div className="text-center space-y-2.5">
          <BrandMasthead />
          <p className="text-xs text-[#6A756E]">正在装填旅途风物行囊...</p>
        </div>
      </div>
    );
  }

  if (errorMsg && !currentBundle) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F7F4EE] p-6">
        <div className="max-w-md rounded-2xl border border-[#DFD6C5] bg-white p-6 text-center shadow-xs">
          <h1 className="font-serif-editorial text-xl font-bold text-[#17201C]">
            尚未检测到编译数据包
          </h1>
          <p className="mt-2 text-sm text-[#546059]">{errorMsg}</p>
          <code className="mt-4 block rounded-lg bg-stone-100 p-2.5 text-xs text-stone-700">
            python3 scripts/build_web_data.py
          </code>
        </div>
      </div>
    );
  }

  const activeDimIndex = currentBundle
    ? currentBundle.city_modules.findIndex((m) => m.dimension === activeDimension)
    : -1;
  const activeDimModule =
    activeDimIndex >= 0 && currentBundle
      ? currentBundle.city_modules[activeDimIndex]
      : undefined;
  const prevDim =
    activeDimIndex > 0 && currentBundle
      ? currentBundle.city_modules[activeDimIndex - 1]
      : null;
  const nextDim =
    currentBundle && activeDimIndex >= 0 && activeDimIndex < currentBundle.city_modules.length - 1
      ? currentBundle.city_modules[activeDimIndex + 1]
      : null;

  const readInCurrentCity = currentCityCards.filter((x) =>
    readIds.has(x.card.id)
  ).length;

  const cityDimCount = currentBundle?.city_modules.length || 10;
  const toponymyModule = currentBundle?.city_modules.find(
    (m) => m.dimension === 'toponymy'
  );

  const activeSectionBreadcrumb =
    activeTab === 'pre_trip'
      ? sceneFilter === 'all'
        ? '在途总览'
        : `场景 · #${SCENE_META[sceneFilter]}`
      : activeTab === 'city'
      ? `城市${cityDimCount}维 · ${DIMENSION_META[activeDimension]?.short || ''}`
      : activeTab === 'spots'
      ? `景区 · ${activeSpotEntry?.spot.name || '门道'}`
      : '共享知识词典';

  return (
    <div className="min-h-dvh bg-[#F7F4EE]">
      {/* Slim Single-Row Sticky Top Reading Bar (48px — only persistent bar on screen) */}
      <header className="sticky top-0 z-30 pt-safe border-b border-[#E3DAC9] bg-[#F7F4EE]/95 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-[880px] items-center justify-between gap-2 px-3 sm:px-6">
          {/* Left: Navigation Drawer Trigger with Current Section Breadcrumb */}
          <button
            type="button"
            onClick={() => setNavDrawerOpen(true)}
            className="inline-flex h-9 min-w-0 max-w-[54vw] items-center gap-2 rounded-xl border border-[#DED4C1] bg-white px-2.5 text-xs font-semibold text-[#17201C] shadow-2xs transition hover:border-[#1B4D3E] active:bg-[#F3EFE6]"
            aria-label="打开章节导航抽屉"
          >
            <Menu className="h-4 w-4 shrink-0 text-[#1B4D3E]" />
            <span className="truncate">{activeSectionBreadcrumb}</span>
          </button>

          {/* Right: Scalable City Picker Button + Search + Bag */}
          <div className="flex shrink-0 items-center gap-1.5">
            {isOffline && (
              <span
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-900"
                title="离线浏览中"
              >
                <WifiOff className="h-4 w-4" />
              </span>
            )}

            <button
              type="button"
              onClick={() => setCityPickerOpen(true)}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#1B4D3E] px-2.5 sm:px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#153D31] active:scale-[0.98]"
              aria-label="切换城市目的地"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-200" />
              <span className="max-w-[72px] truncate">
                {currentBundle?.manifest.name || '选城市'}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-85" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DED4C1] bg-white text-[#3A4740] hover:border-[#1B4D3E] active:bg-[#F3EFE6]"
              aria-label="搜索"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#DED4C1] bg-white px-2.5 text-xs font-semibold text-[#17201C] hover:border-[#1B4D3E] active:bg-[#F3EFE6]"
              aria-label="我的行囊"
            >
              <Backpack className="h-4 w-4 text-[#8A4B08]" />
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] leading-none text-amber-900">
                {favoriteIds.size}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Spacious Full-Width Reading Canvas (No Bottom Bar, No Permanent Sidebar) */}
      <main className="@container mx-auto w-full max-w-[840px] px-3.5 sm:px-7 pt-4 sm:pt-6 pb-20">
        <div
          key={`${activeSlug}-${activeTab}-${activeDimension}-${activeSpotEntry?.spot.spot_slug || activeSpotSlug}`}
          className="animate-content-enter"
        >
        {/* View 1: Pre-Trip & In-Transit */}
        {activeTab === 'pre_trip' && currentBundle && (
          <div className="space-y-6">
            {/* Editorial Masthead Row (Non-interactive) */}
            <div className="flex items-center justify-between px-0.5">
              <BrandMasthead compact />
              <span className="text-[11px] text-[#7A847D]">
                共 {currentCityCards.length} 篇 · 已读 {readInCurrentCity}
              </span>
            </div>

            {/* Hero Banner */}
            <section className="rounded-2xl @lg:rounded-3xl border border-[#DED4C1] bg-gradient-to-br from-[#1B4D3E] via-[#215A49] to-[#163D31] p-5 @lg:p-7 text-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-100/90">
                <span>
                  {currentBundle.manifest.province} · {currentBundle.manifest.name}
                </span>
                <span>最佳季节：{currentBundle.manifest.best_seasons}</span>
              </div>
              <h1 className="mt-2 font-serif-editorial text-xl @lg:text-3xl font-bold leading-snug">
                {currentBundle.manifest.tagline}
              </h1>
              <p className="mt-2.5 text-[14.5px] @lg:text-[15.5px] leading-relaxed text-emerald-50/95">
                {currentBundle.manifest.hero_summary}
              </p>

              <div className="mt-5 grid grid-cols-2 @lg:grid-cols-3 gap-2.5">
                {currentBundle.manifest.quick_facts.map((qf, i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 px-3 py-2.5"
                  >
                    <div className="text-[11px] text-emerald-100/80">{qf.label}</div>
                    <div className="mt-0.5 text-xs @lg:text-sm font-semibold text-white">
                      {qf.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Entry Cards to Jump into City Dimensions & Spots */}
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('city');
                    scrollTop();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[#1B4D3E] shadow-xs transition hover:bg-emerald-50"
                >
                  <span>读懂{currentBundle.manifest.name} · 城市{cityDimCount}维</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('spots');
                    scrollTop();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
                >
                  <span>逛景区看门道 ({currentBundle.spot_guides.length}处)</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </section>

            {/* City Toponymy Evolution Timeline */}
            {currentBundle.manifest.name_evolution &&
              currentBundle.manifest.name_evolution.length > 0 && (
                <NameEvolutionTimeline
                  cityName={currentBundle.manifest.name}
                  items={currentBundle.manifest.name_evolution}
                  toponymyCardCount={toponymyModule?.cards.length}
                  onExploreToponymy={() => {
                    setActiveTab('city');
                    setActiveDimension('toponymy');
                    scrollTop();
                  }}
                />
              )}

            {/* In-Transit Cards */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Train className="h-5 w-5 text-[#1B4D3E]" />
                <h2 className="font-serif-editorial text-lg sm:text-xl font-bold text-[#17201C]">
                  在途车窗看点（高铁 / 航班抵离前必读）
                </h2>
              </div>
              <div className="space-y-3.5">
                {currentBundle.manifest.in_transit_cards.map((card) => (
                  <KnowledgeCardView
                    key={card.id}
                    card={card}
                    entitiesMap={entitiesMap}
                    isRead={readIds.has(card.id)}
                    isFavorite={favoriteIds.has(card.id)}
                    onToggleRead={toggleRead}
                    onToggleFavorite={toggleFavorite}
                    onSelectEntity={(eid) => setSelectedEntityId(eid)}
                  />
                ))}
              </div>
            </section>

            {/* Scene Filter Explorer */}
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-[#8A4B08]" />
                  <h2 className="font-serif-editorial text-lg sm:text-xl font-bold text-[#17201C]">
                    {sceneFilter === 'all'
                      ? '全城精选谈资'
                      : `#${SCENE_META[sceneFilter]} 场景精选`}
                  </h2>
                </div>
                <span className="text-xs text-[#6A756E]">
                  全城共 {currentCityCards.length} 篇
                </span>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => setSceneFilter('all')}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    sceneFilter === 'all'
                      ? 'bg-[#1B4D3E] text-white'
                      : 'bg-white border border-[#DED4C1] text-[#46514B]'
                  }`}
                >
                  全部精选
                </button>
                {(Object.keys(SCENE_META) as SceneTag[]).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSceneFilter(tag)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      sceneFilter === tag
                        ? 'bg-[#1B4D3E] text-white'
                        : 'bg-white border border-[#DED4C1] text-[#46514B]'
                    }`}
                  >
                    #{SCENE_META[tag]}
                  </button>
                ))}
              </div>

              <div className="space-y-3.5">
                {currentCityCards
                  .filter(
                    ({ card }) =>
                      sceneFilter === 'all' || card.scene_tags.includes(sceneFilter)
                  )
                  .slice(0, sceneFilter === 'all' ? 8 : 40)
                  .map(({ card, sectionTitle }) => (
                    <div key={card.id} className="space-y-1">
                      <div className="px-1 text-[11px] font-medium text-[#6A756E]">
                        所属板块：{sectionTitle}
                      </div>
                      <KnowledgeCardView
                        card={card}
                        entitiesMap={entitiesMap}
                        isRead={readIds.has(card.id)}
                        isFavorite={favoriteIds.has(card.id)}
                        onToggleRead={toggleRead}
                        onToggleFavorite={toggleFavorite}
                        onSelectEntity={(eid) => setSelectedEntityId(eid)}
                      />
                    </div>
                  ))}
              </div>
            </section>
          </div>
        )}

        {/* View 2: City Dimensions */}
        {activeTab === 'city' && currentBundle && activeDimModule && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#DED4C1] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1B4D3E]">
                  {currentBundle.manifest.name} · {DIMENSION_META[activeDimModule.dimension]?.label}
                </span>
                <button
                  type="button"
                  onClick={() => setNavDrawerOpen(true)}
                  className="rounded-full bg-[#F3EFE6] px-3 py-1 text-xs font-medium text-[#3A4740] hover:bg-[#EAE2D3]"
                >
                  本维共 {activeDimModule.cards.length} 篇 · 切换维度 ▾
                </button>
              </div>
              <h1 className="mt-1.5 font-serif-editorial text-2xl sm:text-3xl font-bold text-[#17201C]">
                {activeDimModule.title}
              </h1>
              <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-[#46514B]">
                {activeDimModule.overview}
              </p>
            </div>

            {activeDimModule.dimension === 'toponymy' &&
              currentBundle.manifest.name_evolution &&
              currentBundle.manifest.name_evolution.length > 0 && (
                <NameEvolutionTimeline
                  cityName={currentBundle.manifest.name}
                  items={currentBundle.manifest.name_evolution}
                />
              )}

            <div className="space-y-4">
              {activeDimModule.cards.map((card) => (
                <KnowledgeCardView
                  key={card.id}
                  card={card}
                  entitiesMap={entitiesMap}
                  isRead={readIds.has(card.id)}
                  isFavorite={favoriteIds.has(card.id)}
                  onToggleRead={toggleRead}
                  onToggleFavorite={toggleFavorite}
                  onSelectEntity={(eid) => setSelectedEntityId(eid)}
                />
              ))}
            </div>

            {/* Bottom Prev/Next Dimension Navigator */}
            <div className="flex items-center justify-between gap-3 pt-3">
              {prevDim ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveDimension(prevDim.dimension);
                    scrollTop();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DED4C1] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#3A4740] hover:border-[#1B4D3E]"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>{DIMENSION_META[prevDim.dimension]?.short}</span>
                </button>
              ) : (
                <span />
              )}

              {nextDim && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveDimension(nextDim.dimension);
                    scrollTop();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B4D3E] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#153D31]"
                >
                  <span>下一维：{DIMENSION_META[nextDim.dimension]?.short} ({nextDim.cards.length}篇)</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* View 3: Scenic Spots */}
        {activeTab === 'spots' && currentBundle && (
          <div className="space-y-4">
            {/* Compact inline spot switcher & GPS bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5DCCA] bg-white px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[#46514B] min-w-0">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1B4D3E]" />
                <span className="truncate">
                  {userGeo ? userGeo.label : '按距离排序或点左侧目录切换景区'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={requestRealGeo}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1B4D3E]/10 px-2.5 py-1 text-xs font-semibold text-[#1B4D3E]"
                >
                  <Navigation className="h-3 w-3" />
                  <span>离我最近</span>
                </button>
                <button
                  type="button"
                  onClick={userGeo ? () => { setUserGeo(null); setGeoStatus(''); } : activateMockGeo}
                  className="rounded-lg border border-[#D8CEBC] bg-[#FAF7F0] px-2.5 py-1 text-xs font-medium text-[#46514B]"
                >
                  {userGeo ? '重置定位' : '模拟定位'}
                </button>
                <button
                  type="button"
                  onClick={() => setNavDrawerOpen(true)}
                  className="rounded-lg border border-[#D8CEBC] bg-white px-2.5 py-1 text-xs font-semibold text-[#17201C]"
                >
                  切换景区 ▾
                </button>
              </div>
            </div>
            {geoStatus && (
              <div className="px-1 text-xs text-[#1B4D3E]">{geoStatus}</div>
            )}

            {activeSpotEntry && (
              <SpotDetailView
                spot={activeSpotEntry.spot}
                distanceKm={activeSpotEntry.distanceKm}
                entitiesMap={entitiesMap}
                readIds={readIds}
                favoriteIds={favoriteIds}
                onToggleRead={toggleRead}
                onToggleFavorite={toggleFavorite}
                onSelectEntity={(eid) => setSelectedEntityId(eid)}
              />
            )}
          </div>
        )}

        {/* View 4: Cross-City Knowledge Base */}
        {activeTab === 'kb' && kbData && (
          <div className="space-y-4">
            <section className="rounded-2xl border border-[#DED4C1] bg-white p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-serif-editorial text-xl sm:text-2xl font-bold text-[#17201C]">
                    共享轻量知识词典
                  </h1>
                  <p className="mt-0.5 text-xs text-[#546059]">
                    共收录 {Object.keys(kbData.entities_map).length} 个实体，其中{' '}
                    <strong className="text-[#8A4B08]">
                      {kbData.cross_city_ids.length} 个词条
                    </strong>
                    在多城旅途故事中产生跨城关联。
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setKbCrossCityOnly((v) => !v)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    kbCrossCityOnly
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-50 border border-amber-300 text-amber-900'
                  }`}
                >
                  {kbCrossCityOnly
                    ? `✓ 仅看跨城共现词条 (${kbData.cross_city_ids.length})`
                    : `仅看跨城共现词条 (${kbData.cross_city_ids.length})`}
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setKbTypeFilter('all')}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                    kbTypeFilter === 'all'
                      ? 'bg-[#17201C] text-white'
                      : 'bg-[#F3EFE6] text-[#46514B]'
                  }`}
                >
                  全部
                </button>
                {(Object.keys(ENTITY_TYPE_META) as EntityType[]).map((et) => (
                  <button
                    key={et}
                    type="button"
                    onClick={() => setKbTypeFilter(et)}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                      kbTypeFilter === et
                        ? 'bg-[#17201C] text-white'
                        : 'bg-[#F3EFE6] text-[#46514B]'
                    }`}
                  >
                    {ENTITY_TYPE_META[et]}
                  </button>
                ))}
              </div>
            </section>

            <div className="grid grid-cols-1 @lg:grid-cols-2 gap-3">
              {filteredKbEntities.map((ent) => {
                const links = kbData.backlinks[ent.id] || [];
                const destNames = Array.from(new Set(links.map((l) => l.dest_name)));
                return (
                  <button
                    key={ent.id}
                    type="button"
                    onClick={() => setSelectedEntityId(ent.id)}
                    className="flex flex-col justify-between rounded-2xl border border-[#DED4C1] bg-white p-4 text-left transition hover:border-[#1B4D3E] hover:shadow-xs active:bg-[#FAF7F0]"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded bg-[#F3EFE6] px-2 py-0.5 text-[11px] font-medium text-[#46514B]">
                          {ENTITY_TYPE_META[ent.type]} · {ent.era}
                        </span>
                        {destNames.length >= 2 ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            跨{destNames.length}城：{destNames.join(' × ')}
                          </span>
                        ) : destNames.length === 1 ? (
                          <span className="text-[11px] text-[#6A756E]">
                            {destNames[0]} · {links.length}处提及
                          </span>
                        ) : null}
                      </div>
                      <h2 className="mt-2 font-serif-editorial text-lg font-bold text-[#17201C]">
                        {ent.name}
                      </h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#46514B]">
                        {ent.one_liner}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-[#1B4D3E]">
                      <span>
                        {ent.poem_text ? '含完整诗词原文' : `${ent.links.length} 个外部信源`}
                      </span>
                      <span>点击查看详情 →</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        </div>
      </main>

      {/* Left Navigation Drawer */}
      <NavigationDrawer
        open={navDrawerOpen}
        totalCitiesCount={indexData?.destinations.length || 0}
        currentBundle={currentBundle}
        kbData={kbData}
        activeTab={activeTab}
        activeDimension={activeDimension}
        activeSpotSlug={activeSpotEntry?.spot.spot_slug || activeSpotSlug}
        sceneFilter={sceneFilter}
        sortedSpots={sortedSpots}
        userGeoLabel={userGeo?.label || null}
        geoStatus={geoStatus}
        readIds={readIds}
        readInCurrentCity={readInCurrentCity}
        totalCardsInCity={currentCityCards.length}
        onClose={() => setNavDrawerOpen(false)}
        onOpenCityPicker={() => setCityPickerOpen(true)}
        onSelectPreTrip={(scene = 'all') => {
          setActiveTab('pre_trip');
          setSceneFilter(scene);
          scrollTop();
        }}
        onSelectDimension={(dim) => {
          setActiveTab('city');
          setActiveDimension(dim);
          scrollTop();
        }}
        onSelectSpot={(spotSlug, anchorId) => {
          setActiveTab('spots');
          setActiveSpotSlug(spotSlug);
          if (anchorId) {
            window.setTimeout(() => {
              document.getElementById(anchorId)?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              });
            }, 80);
          } else {
            scrollTop();
          }
        }}
        onSelectKb={() => {
          setActiveTab('kb');
          scrollTop();
        }}
        onRequestRealGeo={requestRealGeo}
        onActivateMockGeo={activateMockGeo}
        onResetGeo={() => {
          setUserGeo(null);
          setGeoStatus('');
        }}
      />

      {/* Multi-Dozen Scalable City Picker Drawer */}
      <CityPickerDrawer
        open={cityPickerOpen}
        destinations={indexData?.destinations || []}
        activeSlug={activeSlug}
        recentSlugs={recentSlugs}
        onSelectCity={handleSelectCity}
        onClose={() => setCityPickerOpen(false)}
      />

      {/* Global Search Modal */}
      <SearchModal
        open={searchOpen}
        query={searchQuery}
        cityName={currentBundle?.manifest.name || ''}
        matchedCards={searchResults.matchedCards}
        matchedEntities={searchResults.matchedEntities}
        onQueryChange={setSearchQuery}
        onClose={() => setSearchOpen(false)}
        onSelectEntity={(eid) => setSelectedEntityId(eid)}
        onSelectCard={(card) => {
          if (currentBundle) {
            jumpToCardById(currentBundle.manifest.slug, card.id);
          }
        }}
      />

      {/* Entity Companion Drawer */}
      <EntitySheet
        entity={selectedEntityId ? entitiesMap[selectedEntityId] || null : null}
        backlinks={selectedEntityId ? kbData?.backlinks[selectedEntityId] || [] : []}
        onClose={() => setSelectedEntityId(null)}
        onJumpToBacklink={handleJumpToBacklink}
      />

      {/* Personal Bag Drawer */}
      <MyBagDrawer
        open={bagOpen}
        favoriteItems={savedFavoriteItems}
        readCount={readInCurrentCity}
        totalCardsInCity={currentCityCards.length}
        currentCityName={currentBundle?.manifest.name || ''}
        onClose={() => setBagOpen(false)}
        onRemoveFavorite={toggleFavorite}
        onJumpToCard={(item) => {
          setBagOpen(false);
          jumpToCardById(item.destSlug, item.card.id);
        }}
      />
    </div>
  );
}
