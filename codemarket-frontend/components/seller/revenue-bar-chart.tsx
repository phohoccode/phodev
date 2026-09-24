"use client";

import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { EmptyState } from "@/components/common/empty-state";
import { formatCurrency } from "@/lib/utils";
import {
  formatRevenueAxisValue,
  type RevenueChartPoint,
} from "@/lib/revenue-chart";

const CHART = {
  width: 720,
  height: 320,
  margin: { top: 24, right: 18, bottom: 54, left: 68 },
};

function niceStep(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const rounded = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return rounded * magnitude;
}

function buildAxis(values: readonly number[]) {
  const minimum = Math.min(0, ...values);
  const maximum = Math.max(0, ...values);
  if (minimum === 0 && maximum === 0) {
    return { minimum: 0, maximum: 1, ticks: [0] };
  }

  const step = niceStep((maximum - minimum) / 4);
  const axisMinimum = Math.floor(minimum / step) * step;
  const axisMaximum = Math.ceil(maximum / step) * step || step;
  const ticks: number[] = [];
  for (let tick = axisMinimum; tick <= axisMaximum + step / 100; tick += step) {
    ticks.push(Number(tick.toFixed(6)));
  }
  return { minimum: axisMinimum, maximum: axisMaximum, ticks };
}

export function RevenueBarChart({
  data,
  loading = false,
  refreshing = false,
  error,
  onRetry,
}: {
  data: readonly RevenueChartPoint[];
  loading?: boolean;
  refreshing?: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  const titleId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const axis = useMemo(
    () => buildAxis(data.map((item) => item.revenue)),
    [data],
  );
  const plotWidth = CHART.width - CHART.margin.left - CHART.margin.right;
  const plotHeight = CHART.height - CHART.margin.top - CHART.margin.bottom;
  const range = axis.maximum - axis.minimum || 1;
  const y = (value: number) =>
    CHART.margin.top + ((axis.maximum - value) / range) * plotHeight;
  const zeroY = y(0);
  const bandWidth = data.length ? plotWidth / data.length : plotWidth;
  const barWidth = Math.min(64, Math.max(16, bandWidth * 0.64));
  const labelStep = Math.max(1, Math.ceil(data.length / 12));
  const activePoint = activeIndex == null ? null : data[activeIndex] ?? null;

  if (loading) return <RevenueChartSkeleton />;

  if (error && !data.length) {
    return (
      <div className="border-2 border-black bg-punch p-4 text-black shadow-brutal-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0">
            <p className="font-black uppercase">Không thể tải dữ liệu doanh thu.</p>
            <p className="mt-1 text-sm font-semibold">{error}</p>
            {onRetry ? (
              <button
                type="button"
                className="mt-3 inline-flex items-center gap-1.5 border-2 border-black bg-white px-3 py-2 text-sm font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid"
                onClick={onRetry}
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                Thử lại
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (!data.length) {
    return (
      <EmptyState
        title="Chưa có doanh thu trong khoảng thời gian này."
        description="Doanh thu sẽ xuất hiện khi bạn có đơn hàng hợp lệ đã thanh toán."
      />
    );
  }

  return (
    <div className="min-w-0">
      {error ? (
        <div className="mb-3 flex flex-col gap-2 border-2 border-black bg-punch/40 p-3 text-sm font-bold sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-2">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            Không thể cập nhật dữ liệu doanh thu.
          </span>
          {onRetry ? (
            <button
              type="button"
              className="inline-flex w-fit items-center gap-1.5 border-2 border-black bg-white px-3 py-2 text-xs font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-acid focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid"
              onClick={onRetry}
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Thử lại
            </button>
          ) : null}
        </div>
      ) : null}
      {refreshing ? (
        <p className="mb-2 inline-flex items-center gap-2 text-xs font-black uppercase text-muted" role="status">
          <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
          Đang cập nhật doanh thu...
        </p>
      ) : null}
      <div className="h-[260px] min-w-0 sm:h-[300px]">
        <svg
          viewBox={`0 0 ${CHART.width} ${CHART.height}`}
          className="h-full w-full"
          role="img"
          aria-labelledby={titleId}
        >
          <title id={titleId}>{`Biểu đồ doanh thu ${data.length} tháng gần nhất`}</title>
          {axis.ticks.map((tick) => {
            const tickY = y(tick);
            return (
              <g key={tick}>
                <line
                  x1={CHART.margin.left}
                  x2={CHART.width - CHART.margin.right}
                  y1={tickY}
                  y2={tickY}
                  stroke="var(--foreground)"
                  strokeOpacity="0.12"
                  strokeWidth="1"
                />
                <text
                  x={CHART.margin.left - 12}
                  y={tickY + 4}
                  textAnchor="end"
                  fill="var(--muted-foreground)"
                  fontFamily="var(--font-plus-jakarta)"
                  fontSize="12"
                  fontWeight="800"
                >
                  {formatRevenueAxisValue(tick)}
                </text>
              </g>
            );
          })}
          <line
            x1={CHART.margin.left}
            x2={CHART.width - CHART.margin.right}
            y1={zeroY}
            y2={zeroY}
            stroke="var(--border)"
            strokeWidth="2"
          />
          {data.map((point, index) => {
            const valueY = y(point.revenue);
            const barY = point.revenue >= 0 ? valueY : zeroY;
            const barHeight = Math.max(2, Math.abs(zeroY - valueY));
            const x = CHART.margin.left + bandWidth * index + (bandWidth - barWidth) / 2;
            const isActive = activeIndex === index;
            return (
              <g key={point.key}>
                <rect
                  x={x}
                  y={barY}
                  width={barWidth}
                  height={barHeight}
                  fill="var(--primary)"
                  stroke="var(--border)"
                  strokeWidth={isActive ? 3 : 2}
                  tabIndex={0}
                  role="img"
                  aria-label={`${point.tooltipLabel}: doanh thu ${formatCurrency(point.revenue)}`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseLeave={() => setActiveIndex(null)}
                  onFocus={() => setActiveIndex(index)}
                  onBlur={() => setActiveIndex(null)}
                  onClick={() => setActiveIndex(activeIndex === index ? null : index)}
                />
                {index % labelStep === 0 || index === data.length - 1 ? (
                  <text
                    x={x + barWidth / 2}
                    y={CHART.height - 18}
                    textAnchor="middle"
                    fill="var(--foreground)"
                    fontFamily="var(--font-plus-jakarta)"
                    fontSize="12"
                    fontWeight="800"
                  >
                    {point.label}
                  </text>
                ) : null}
              </g>
            );
          })}
          {activePoint && activeIndex != null ? (
            <g pointerEvents="none">
              {(() => {
                const x =
                  CHART.margin.left +
                  bandWidth * activeIndex +
                  (bandWidth - barWidth) / 2 +
                  barWidth / 2;
                const yPosition = Math.min(
                  CHART.height - 58,
                  Math.max(CHART.margin.top, y(activePoint.revenue) - 66),
                );
                const tooltipWidth = 176;
                const tooltipX = Math.min(
                  Math.max(4, x - tooltipWidth / 2),
                  CHART.width - tooltipWidth - 4,
                );
                return (
                  <>
                    <rect
                      x={tooltipX}
                      y={yPosition}
                      width={tooltipWidth}
                      height="52"
                      fill="var(--foreground)"
                      stroke="var(--border)"
                      strokeWidth="2"
                    />
                    <text
                      x={tooltipX + 10}
                      y={yPosition + 19}
                      fill="var(--card)"
                      fontFamily="var(--font-plus-jakarta)"
                      fontSize="12"
                      fontWeight="800"
                    >
                      {activePoint.tooltipLabel}
                    </text>
                    <text
                      x={tooltipX + 10}
                      y={yPosition + 39}
                      fill="var(--primary)"
                      fontFamily="var(--font-plus-jakarta)"
                      fontSize="12"
                      fontWeight="800"
                    >
                      Doanh thu {formatCurrency(activePoint.revenue)}
                    </text>
                  </>
                );
              })()}
            </g>
          ) : null}
        </svg>
      </div>
      <p className="sr-only">
        {data.map((point) => `${point.tooltipLabel}: ${formatCurrency(point.revenue)}`).join(". ")}
      </p>
    </div>
  );
}

function RevenueChartSkeleton() {
  return (
    <div
      className="h-[260px] border-2 border-black/10 bg-paper p-4 sm:h-[300px]"
      aria-busy="true"
      aria-label="Đang tải biểu đồ doanh thu"
      role="status"
    >
      <div className="flex h-full items-end gap-3 border-b-2 border-l-2 border-black/20 px-5 pb-0 pt-5 sm:gap-5 sm:px-10">
        {[35, 56, 42, 76, 62, 88, 50, 72].map((height, index) => (
          <span
            key={index}
            className="min-w-3 flex-1 animate-pulse border-2 border-black/10 bg-white"
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
    </div>
  );
}
