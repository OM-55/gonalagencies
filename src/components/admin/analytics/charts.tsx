"use client";

import * as React from "react";
import type {
  ProductTrendPoint,
  SalesTrendPoint,
} from "@/lib/analytics/types";
import { formatINR } from "@/lib/utils";

function formatCompactINR(value: number): string {
  if (value >= 10_000_000) return `₹${(value / 10_000_000).toFixed(1)}Cr`;
  if (value >= 100_000) return `₹${(value / 100_000).toFixed(1)}L`;
  if (value >= 1_000) return `₹${(value / 1_000).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
}

/**
 * Responsive zero-dependency SVG Revenue Trend Chart (Online Revenue + Showroom Sales).
 * Adapts cleanly to Light/Dark tokens, mobile viewports, and print mode.
 */
export function RevenueTrendChart({
  data,
}: {
  data: SalesTrendPoint[];
}) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-token-md border border-dashed border-line bg-canvas text-xs text-ink-secondary">
        No trend data for the selected date range.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.map((d) => d.onlineRevenue + d.showroomRevenue)
  );
  const svgWidth = 720;
  const svgHeight = 230;
  const padLeft = 58;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const slotW = plotW / data.length;
  const barW = Math.max(4, Math.min(28, slotW * 0.62));
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const labelStride = Math.max(1, Math.ceil(data.length / 8));

  const activePoint =
    hoveredIdx !== null && data[hoveredIdx] ? data[hoveredIdx] : null;

  return (
    <div className="space-y-3">
      {/* Legend + Active Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink-primary">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-brand-primary" />
            Online Revenue
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-ink-primary">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-brand-accent" />
            Showroom Sales
          </span>
        </div>
        <div className="min-h-[18px] text-[11px] text-ink-secondary">
          {activePoint ? (
            <span className="font-semibold text-ink-primary">
              {activePoint.label}: Online{" "}
              {formatINR(activePoint.onlineRevenue)} · Showroom{" "}
              {formatINR(activePoint.showroomRevenue)} ·{" "}
              {activePoint.validOrders} valid order
              {activePoint.validOrders === 1 ? "" : "s"}
              {activePoint.cancelledOrders > 0
                ? ` (${activePoint.cancelledOrders} cancelled)`
                : ""}
            </span>
          ) : (
            <span>Hover or tap any bar for period breakdown</span>
          )}
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-56 w-full select-none"
          role="img"
          aria-label="Sales revenue trend chart"
        >
          {/* Horizontal gridlines + Y-axis labels */}
          {yTicks.map((ratio) => {
            const y = padTop + plotH * (1 - ratio);
            const val = maxVal * ratio;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={ratio === 0 ? 0.25 : 0.1}
                  strokeDasharray={ratio === 0 ? undefined : "3 3"}
                  className="text-ink-secondary"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-ink-secondary text-[10px]"
                >
                  {formatCompactINR(val)}
                </text>
              </g>
            );
          })}

          {/* Stacked bars */}
          {data.map((pt, idx) => {
            const xCenter = padLeft + slotW * idx + slotW / 2;
            const x = xCenter - barW / 2;
            const onlineH = (pt.onlineRevenue / maxVal) * plotH;
            const showroomH = (pt.showroomRevenue / maxVal) * plotH;
            const baseY = padTop + plotH;
            const onlineY = baseY - onlineH;
            const showroomY = onlineY - showroomH;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={pt.bucketDate}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() =>
                  setHoveredIdx((prev) => (prev === idx ? null : idx))
                }
                className="cursor-pointer"
              >
                {/* Invisible full-column hit target */}
                <rect
                  x={padLeft + slotW * idx}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                />
                {isHovered && (
                  <rect
                    x={padLeft + slotW * idx}
                    y={padTop}
                    width={slotW}
                    height={plotH}
                    fill="currentColor"
                    fillOpacity={0.05}
                    className="text-brand-primary"
                  />
                )}
                {onlineH > 0 && (
                  <rect
                    x={x}
                    y={onlineY}
                    width={barW}
                    height={Math.max(2, onlineH)}
                    rx={2}
                    className="fill-brand-primary transition-opacity"
                    fillOpacity={isHovered ? 1 : 0.88}
                  />
                )}
                {showroomH > 0 && (
                  <rect
                    x={x}
                    y={showroomY}
                    width={barW}
                    height={Math.max(2, showroomH)}
                    rx={2}
                    className="fill-brand-accent transition-opacity"
                    fillOpacity={isHovered ? 1 : 0.9}
                  />
                )}
                {(idx % labelStride === 0 || idx === data.length - 1) && (
                  <text
                    x={xCenter}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    className="fill-ink-secondary text-[10px]"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Compact responsive horizontal share bars for Categories, Brands, and Statuses.
 */
export function HorizontalShareBars({
  items,
  emptyLabel = "No data in selected period.",
  tone = "primary",
}: {
  items: {
    key: string;
    label: string;
    primaryValue: string;
    secondaryLabel?: string;
    numericValue: number;
    percent?: number;
  }[];
  emptyLabel?: string;
  tone?: "primary" | "accent";
}) {
  if (items.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-ink-secondary">{emptyLabel}</p>
    );
  }

  const max = Math.max(1, ...items.map((i) => i.numericValue));

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const widthPct = Math.max(
          item.numericValue > 0 ? 3 : 0,
          Math.min(100, (item.numericValue / max) * 100)
        );
        return (
          <div key={item.key} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-ink-primary">
                {item.label}
              </span>
              <span className="price-numeric shrink-0 font-bold text-ink-primary">
                {item.primaryValue}
                {item.percent !== undefined && (
                  <span className="ml-1 font-normal text-ink-secondary">
                    ({item.percent}%)
                  </span>
                )}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-subtle">
              <div
                className={
                  tone === "accent"
                    ? "h-full rounded-full bg-brand-accent transition-all"
                    : "h-full rounded-full bg-brand-primary transition-all"
                }
                style={{ width: `${widthPct}%` }}
              />
            </div>
            {item.secondaryLabel && (
              <p className="text-[11px] text-ink-secondary">
                {item.secondaryLabel}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Compact SVG bar chart for Product Performance Over Time.
 */
export function ProductTrendChart({
  data,
}: {
  data: ProductTrendPoint[];
}) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-token-md border border-dashed border-line bg-canvas text-xs text-ink-secondary">
        No product sales recorded in this period.
      </div>
    );
  }

  const maxRev = Math.max(1, ...data.map((d) => d.revenue));
  const svgWidth = 640;
  const svgHeight = 180;
  const padLeft = 54;
  const padRight = 12;
  const padTop = 12;
  const padBottom = 28;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const slotW = plotW / data.length;
  const barW = Math.max(4, Math.min(24, slotW * 0.6));
  const stride = Math.max(1, Math.ceil(data.length / 7));
  const active = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="space-y-2">
      <div className="min-h-[18px] text-[11px] text-ink-secondary">
        {active ? (
          <span className="font-semibold text-ink-primary">
            {active.label}: {active.unitsSold} unit
            {active.unitsSold === 1 ? "" : "s"} · {formatINR(active.revenue)}
          </span>
        ) : (
          <span>Hover or tap bars to inspect units sold and revenue</span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="h-44 w-full select-none"
        role="img"
        aria-label="Product performance over time"
      >
        {[0, 0.5, 1].map((r) => {
          const y = padTop + plotH * (1 - r);
          return (
            <g key={r}>
              <line
                x1={padLeft}
                y1={y}
                x2={svgWidth - padRight}
                y2={y}
                stroke="currentColor"
                strokeOpacity={r === 0 ? 0.25 : 0.1}
                strokeDasharray={r === 0 ? undefined : "3 3"}
                className="text-ink-secondary"
              />
              <text
                x={padLeft - 6}
                y={y + 4}
                textAnchor="end"
                className="fill-ink-secondary text-[10px]"
              >
                {formatCompactINR(maxRev * r)}
              </text>
            </g>
          );
        })}
        {data.map((pt, idx) => {
          const xCenter = padLeft + slotW * idx + slotW / 2;
          const h = (pt.revenue / maxRev) * plotH;
          const y = padTop + plotH - h;
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={pt.bucketDate}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() =>
                setHoveredIdx((prev) => (prev === idx ? null : idx))
              }
              className="cursor-pointer"
            >
              <rect
                x={padLeft + slotW * idx}
                y={padTop}
                width={slotW}
                height={plotH}
                fill="transparent"
              />
              {h > 0 && (
                <rect
                  x={xCenter - barW / 2}
                  y={y}
                  width={barW}
                  height={Math.max(2, h)}
                  rx={2}
                  className="fill-brand-accent"
                  fillOpacity={isHovered ? 1 : 0.85}
                />
              )}
              {(idx % stride === 0 || idx === data.length - 1) && (
                <text
                  x={xCenter}
                  y={svgHeight - 8}
                  textAnchor="middle"
                  className="fill-ink-secondary text-[10px]"
                >
                  {pt.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
