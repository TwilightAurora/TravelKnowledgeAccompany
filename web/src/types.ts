export type EntityType = 'person' | 'work' | 'concept' | 'event' | 'species' | 'place';

export type LinkSite =
  | 'baike'
  | 'wikipedia_zh'
  | 'wikipedia_en'
  | 'gushiwen'
  | 'museum'
  | 'gov'
  | 'iplant'
  | 'other';

export interface EntityLink {
  site: LinkSite;
  label: string;
  url: string;
}

export interface KBEntity {
  id: string;
  type: EntityType;
  name: string;
  aliases: string[];
  era: string;
  one_liner: string;
  poem_text: string;
  poem_author_info: string;
  links: EntityLink[];
}

export interface BacklinkItem {
  dest_slug: string;
  dest_name: string;
  scope: 'city' | 'spot' | 'transit';
  section_slug: string;
  section_title: string;
  card_id: string;
  card_title: string;
}

export interface KBBundle {
  updated_at: string;
  entities_map: Record<string, KBEntity>;
  backlinks: Record<string, BacklinkItem[]>;
  cross_city_ids: string[];
}

export type EpistemicTag = 'verified_fact' | 'scholarly_debate' | 'folklore_legend';

export type SceneTag =
  | 'pre_trip'
  | 'in_transit'
  | 'citywalk'
  | 'on_site'
  | 'dining_chat'
  | 'rainy_day'
  | 'night_vibe';

export interface GeoPoint {
  lat: number;
  lng: number;
  place_name?: string;
}

export interface CardSource {
  title: string;
  url: string;
}

export interface KnowledgeCard {
  id: string;
  title: string;
  sub_category: string;
  hook: string;
  body_md: string;
  takeaway: string;
  epistemic_tag: EpistemicTag;
  scene_tags: SceneTag[];
  geo?: GeoPoint;
  related_entities: string[];
  sources: CardSource[];
}

export type CityDimension =
  | 'poetry'
  | 'toponymy'
  | 'geography'
  | 'history'
  | 'economy'
  | 'folklore'
  | 'cuisine'
  | 'celebrities'
  | 'ecology'
  | 'architecture_infra';

export interface CityModule {
  destination_slug: string;
  dimension: CityDimension;
  title: string;
  overview: string;
  cards: KnowledgeCard[];
}

export type SpotCategory = 'ancient_arch' | 'nature' | 'museum' | 'historic_district';
export type AuthLevel = 'authentic' | 'historical_rebuild' | 'modern_replica';

export interface AuthenticityItem {
  item_name: string;
  level: AuthLevel;
  era_note: string;
  tip: string;
}

export interface MustSeeItem {
  title: string;
  why_special: string;
}

export interface OnSitePoem {
  entity_id: string;
  spot_location: string;
  context_note: string;
}

export interface SpotGuide {
  destination_slug: string;
  spot_slug: string;
  name: string;
  category: SpotCategory;
  geo: Required<GeoPoint>;
  suggested_duration: string;
  value_anchor: {
    status_coordinate: string;
    founding_motive: string;
    name_origin: string;
  };
  authenticity_guide: AuthenticityItem[];
  must_see_top: MustSeeItem[];
  hidden_gems: string[];
  on_site_poems: OnSitePoem[];
  route_and_photo_tips: {
    ancient_logic_route: string;
    best_photo_moment: string;
  };
  cards: KnowledgeCard[];
}

export interface NameEvolutionItem {
  period: string;
  name: string;
  note: string;
}

export interface DestinationManifest {
  slug: string;
  name: string;
  province: string;
  tagline: string;
  hero_summary: string;
  center_geo: { lat: number; lng: number };
  best_seasons: string;
  quick_facts: Array<{ label: string; value: string }>;
  name_evolution: NameEvolutionItem[];
  in_transit_cards: KnowledgeCard[];
  city_dimensions: CityDimension[];
  spots: string[];
  generated_at: string;
}

export interface DestinationBundle {
  manifest: DestinationManifest;
  city_modules: CityModule[];
  spot_guides: SpotGuide[];
  referenced_entities: Record<string, KBEntity>;
}

export interface IndexDestinationSummary {
  slug: string;
  name: string;
  province: string;
  tagline: string;
  center_geo: { lat: number; lng: number };
  spot_count: number;
  card_count: number;
  generated_at: string;
}

export interface IndexBundle {
  built_at: string;
  stats: {
    destination_count: number;
    total_cards: number;
    total_spots: number;
    total_kb_entities: number;
    cross_city_entities: number;
  };
  destinations: IndexDestinationSummary[];
}
