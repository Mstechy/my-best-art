import type { ReactNode } from "react";

import { ESTIMATED_CARD_BODY_HEIGHT } from "@/hooks/useMasonryLayout";

export interface ProductRailItem {
  id: string;
}

type ProductRailProps<T extends ProductRailItem> = {
  items: readonly T[];
  label: string;
  loading?: boolean;
  skeletonCount?: number;
  renderItem: (item: T, index: number, state: { priority: boolean }) => ReactNode;
};

const SKELETON_RATIOS = [1, 0.75, 0.85, 1];
const SKELETON_TILE_CLASS =
  "w-full animate-pulse overflow-hidden rounded-xl border border-border bg-card";

/**
 * Mobile-only product preview rail for homepage merchandising modules.
 *
 * The rail intentionally shows a partial next card through its fixed card width;
 * it does not auto-scroll or alter the source feed. Full catalogue surfaces keep
 * their dedicated grid components instead.
 */
export function ProductRail<T extends ProductRailItem>({
  items,
  label,
  loading = false,
  skeletonCount = 4,
  renderItem,
}: ProductRailProps<T>) {
  return (
    <div
      role="list"
      aria-label={label}
      data-feed-layout="mobile-rail"
      className="flex snap-x gap-3 overflow-x-auto scrollbar-hide pb-2"
    >
      {loading
        ? Array.from({ length: Math.min(skeletonCount, 4) }).map((_, index) => (
            <div
              key={`skeleton-${index}`}
              role="listitem"
              aria-hidden="true"
              className="w-[72vw] max-w-[270px] shrink-0 snap-start"
            >
              <div className={SKELETON_TILE_CLASS}>
                <div
                  className="w-full bg-muted"
                  style={{ aspectRatio: SKELETON_RATIOS[index % SKELETON_RATIOS.length] }}
                />
                <div className="space-y-2 p-3" style={{ height: ESTIMATED_CARD_BODY_HEIGHT }}>
                  <div className="h-3 w-3/4 rounded bg-muted" />
                  <div className="h-4 w-1/3 rounded bg-muted" />
                  <div className="h-3 w-1/2 rounded bg-muted" />
                </div>
              </div>
            </div>
          ))
        : items.map((item, index) => (
            <div
              key={item.id}
              role="listitem"
              className="w-[72vw] max-w-[270px] shrink-0 snap-start"
            >
              {renderItem(item, index, { priority: index < 2 })}
            </div>
          ))}
    </div>
  );
}
