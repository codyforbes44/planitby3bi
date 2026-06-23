import { Fragment, memo, useRef, type ReactNode } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";

type Item = { id: string };

/**
 * Renders `items` either as a plain stack (when below `threshold`) or as a
 * windowed virtual list anchored to the page scroller. Children must be
 * block-level (divs); rows are absolutely positioned in virtual mode so
 * the container takes the full intrinsic height.
 *
 * Use `<VirtualList>` for any list that can grow past ~40 rows. Below that
 * the cost of virtualization (measurement, absolute positioning, missing
 * native CSS like `divide-y`) outweighs the benefit.
 */
function VirtualListImpl<T extends Item>({
  items,
  renderItem,
  estimateSize = 72,
  overscan = 8,
  threshold = 40,
  className,
  ariaLabel,
}: {
  items: T[];
  renderItem: (item: T, index: number) => ReactNode;
  estimateSize?: number;
  overscan?: number;
  threshold?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const virtualize = items.length >= threshold;

  const virtualizer = useWindowVirtualizer({
    count: virtualize ? items.length : 0,
    estimateSize: () => estimateSize,
    overscan,
    getItemKey: (i) => items[i]?.id ?? i,
    scrollMargin: ref.current?.offsetTop ?? 0,
  });

  if (!virtualize) {
    return (
      <div ref={ref} role="list" aria-label={ariaLabel} className={className}>
        {items.map((it, i) => (
          <Fragment key={it.id}>{renderItem(it, i)}</Fragment>
        ))}
      </div>
    );
  }

  const virtualItems = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();
  const scrollMargin = virtualizer.options.scrollMargin;

  return (
    <div
      ref={ref}
      role="list"
      aria-label={ariaLabel}
      className={className}
      style={{ height: totalSize, position: "relative" }}
    >
      {virtualItems.map((vi) => (
        <div
          key={vi.key}
          data-index={vi.index}
          ref={virtualizer.measureElement}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            transform: `translateY(${vi.start - scrollMargin}px)`,
          }}
        >
          {renderItem(items[vi.index]!, vi.index)}
        </div>
      ))}
    </div>
  );
}

export const VirtualList = memo(VirtualListImpl) as typeof VirtualListImpl;