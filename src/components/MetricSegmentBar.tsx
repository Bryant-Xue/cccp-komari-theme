/**
 * CCCP calibrated industrial telemetry bar — smooth CSS width transition
 * with engraved 25/50/75% ruler ticks and automatic high-load crimson zone.
 * @license SPDX-License-Identifier: MIT
 */

import React from "react";
import {
  METRIC_BAR_SEGMENTS,
  metricWidgetGridClass,
} from "@/lib/latencyDisplay";

type MetricPercentBarProps = {
  percent: number;
  valueClassName: string;
  fillClassName: string;
  textPrimaryClass: string;
};

export function MetricPercentBar({
  percent,
  valueClassName,
  textPrimaryClass,
}: MetricPercentBarProps) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const toneClass =
    clamped >= 80
      ? "cccp-bar-fill--hot"
      : clamped >= 60
        ? "cccp-bar-fill--warn"
        : "";

  return (
    <span className={`${metricWidgetGridClass} ${textPrimaryClass}`}>
      <span className={`text-right font-bold tabular-nums ${valueClassName}`}>
        {clamped.toFixed(1)}%
      </span>
      <span className="cccp-bar-track" aria-hidden>
        <span
          className={`cccp-bar-fill ${toneClass}`}
          style={{ width: `${clamped.toFixed(1)}%` }}
        />
      </span>
    </span>
  );
}

type MetricBarTrackProps = {
  filled?: number;
  fillClassName?: string;
  segmentCount?: number;
  children?: React.ReactNode;
};

export function MetricBarTrack({
  filled = 0,
  segmentCount = METRIC_BAR_SEGMENTS,
  children,
}: MetricBarTrackProps) {
  if (children) {
    return (
      <span
        className="inline-flex h-2.5 w-full items-stretch border border-zen-line-strong px-[2px] box-border bg-zen-fill-muted/40"
        aria-hidden
      >
        {children}
      </span>
    );
  }

  const pct = segmentCount > 0 ? Math.max(0, Math.min(100, (filled / segmentCount) * 100)) : 0;
  const toneClass =
    pct >= 80 ? "cccp-bar-fill--hot" : pct >= 60 ? "cccp-bar-fill--warn" : "";

  return (
    <span className="cccp-bar-track" aria-hidden>
      <span
        className={`cccp-bar-fill ${toneClass}`}
        style={{ width: `${pct.toFixed(1)}%` }}
      />
    </span>
  );
}
