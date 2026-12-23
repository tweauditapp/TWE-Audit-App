import { useEffect, useMemo, useRef, useState } from 'react';
import { CHECKLIST_SECTIONS } from '../data/checklist';
import { SECTION_LINE_COLOURS } from '../lib/charts';
import type { CentreAuditPoint } from '../lib/history';

const NAVY = '#1B2A3A';
const TEAL = '#1F6F6A';
const MAROON = '#761512';
const GRID = '#E3E8EE';
const MUTED = '#5B6775';
const PASS = 80;
const CHART_HEIGHT = 230;

function useMeasuredWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => setWidth(Math.max(220, Math.round(node.getBoundingClientRect().width)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

function formatPercent(value: number): string {
  return (Math.round(value * 10) / 10).toString() + '%';
}

function GridAndAxis({
  left,
  right,
  top,
  plotH,
}: {
  left: number;
  right: number;
  top: number;
  plotH: number;
}) {
  return (
    <g>
      {[0, 20, 40, 60, 80, 100].map((tick) => {
        const y = top + plotH - (tick / 100) * plotH;
        return (
          <g key={tick}>
            <line x1={left} x2={right} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
            <text x={left - 6} y={y + 3.5} textAnchor="end" fontSize={10} fill={MUTED}>
              {tick}%
            </text>
          </g>
        );
      })}
      <line
        x1={left}
        x2={right}
        y1={top + plotH - (PASS / 100) * plotH}
        y2={top + plotH - (PASS / 100) * plotH}
        stroke={MAROON}
        strokeWidth={1.25}
        strokeDasharray="5 4"
      />
    </g>
  );
}

function ChartHeading({ title }: { title: string }) {
  return (
    <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h3 className="text-sm font-semibold text-navy">{title}</h3>
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-maroon">
        <svg width="18" height="4" aria-hidden="true">
          <line x1="0" x2="18" y1="2" y2="2" stroke={MAROON} strokeWidth="1.5" strokeDasharray="5 4" />
        </svg>
        80% pass mark
      </span>
    </div>
  );
}

function OverallBarChart({ points }: { points: Array<{ label: string; value: number }> }) {
  const { ref, width } = useMeasuredWidth<HTMLDivElement>();
  const height = CHART_HEIGHT;
  const pad = { top: 22, right: 8, bottom: 26, left: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const baseY = pad.top + plotH;
  const passY = baseY - (PASS / 100) * plotH;
  const slot = plotW / Math.max(points.length, 1);
  const barW = Math.min(48, slot * 0.5);

  return (
    <div ref={ref} className="w-full">
      <svg
        width={width}
        height={height}
        viewBox={'0 0 ' + width + ' ' + height}
        role="img"
        aria-label={'Overall audit results: ' + points.map((p) => p.label + ' ' + formatPercent(p.value)).join(', ')}
        className="block"
        style={{ fontFamily: 'inherit' }}
      >
        <GridAndAxis left={pad.left} right={pad.left + plotW} top={pad.top} plotH={plotH} />
        {points.map((point, index) => {
          const value = Math.max(0, Math.min(100, point.value));
          const cx = pad.left + slot * index + slot / 2;
          const barTop = baseY - (value / 100) * plotH;
          // Place the value label above the bar, unless it would collide with the 80% pass line.
          let labelY = barTop - 6;
          let labelFill = NAVY;
          const nearPassLine = labelY < passY + 5 && labelY > passY - 13;
          if (nearPassLine) {
            if (value >= PASS) {
              labelY = passY - 7;
            } else if (barTop + 16 < baseY) {
              labelY = barTop + 14;
              labelFill = '#FFFFFF';
            } else {
              labelY = passY - 7;
            }
          }
          if (labelY < 11) labelY = 11;
          return (
            <g key={point.label + '-' + index}>
              <rect
                x={cx - barW / 2}
                y={barTop}
                width={barW}
                height={Math.max(0, baseY - barTop)}
                rx={4}
                fill={point.value >= PASS ? TEAL : MAROON}
              />
              <text x={cx} y={labelY} textAnchor="middle" fontSize={11} fontWeight={700} fill={labelFill}>
                {formatPercent(point.value)}
              </text>
              <text x={cx} y={baseY + 17} textAnchor="middle" fontSize={11} fill={MUTED}>
                {point.label}
              </text>
            </g>
          );
        })}
        <line x1={pad.left} x2={pad.left + plotW} y1={baseY} y2={baseY} stroke="#C5CED8" strokeWidth={1} />
      </svg>
    </div>
  );
}

function SectionLineChart({
  labels,
  series,
}: {
  labels: string[];
  series: Array<{ label: string; colour: string; values: number[] }>;
}) {
  const { ref, width } = useMeasuredWidth<HTMLDivElement>();
  const height = CHART_HEIGHT;
  const pad = { top: 14, right: 12, bottom: 26, left: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const baseY = pad.top + plotH;
  const xFor = (index: number) =>
    pad.left + (labels.length <= 1 ? plotW / 2 : (index / (labels.length - 1)) * plotW);
  const yFor = (value: number) => baseY - (Math.max(0, Math.min(100, value)) / 100) * plotH;

  return (
    <div ref={ref} className="w-full">
      <svg
        width={width}
        height={height}
        viewBox={'0 0 ' + width + ' ' + height}
        role="img"
        aria-label="Section A to I percentage scores"
        className="block"
        style={{ fontFamily: 'inherit' }}
      >
        <GridAndAxis left={pad.left} right={pad.left + plotW} top={pad.top} plotH={plotH} />
        {series.map((entry) => (
          <g key={entry.label}>
            <polyline
              points={entry.values.map((value, index) => xFor(index) + ',' + yFor(value)).join(' ')}
              fill="none"
              stroke={entry.colour}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {entry.values.map((value, index) => (
              <circle key={index} cx={xFor(index)} cy={yFor(value)} r={3} fill="#FFFFFF" stroke={entry.colour} strokeWidth={2} />
            ))}
          </g>
        ))}
        {labels.map((label, index) => (
          <text key={label + '-' + index} x={xFor(index)} y={baseY + 17} textAnchor="middle" fontSize={11} fill={MUTED}>
            {label}
          </text>
        ))}
        <line x1={pad.left} x2={pad.left + plotW} y1={baseY} y2={baseY} stroke="#C5CED8" strokeWidth={1} />
      </svg>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1" aria-label="Sections">
        {series.map((entry) => (
          <li key={entry.label} className="inline-flex items-center gap-1 text-[11px] font-medium text-ink">
            <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: entry.colour }} />
            {entry.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TrendCharts({ history }: { history: CentreAuditPoint[] }) {
  const scoredHistory = useMemo(
    () => history.filter((point) => point.score.scoreState !== 'unscored'),
    [history],
  );

  if (history.length === 0) {
    return <p className="text-sm text-muted">No earlier audits are on record for this centre yet.</p>;
  }

  if (scoredHistory.length === 0) {
    return <p className="text-sm text-muted">Trend charts appear after the first checklist item is reviewed.</p>;
  }

  const yearLabels = scoredHistory.map((point) => point.audit.auditDate.slice(0, 4));

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="min-w-0 rounded-xl border border-line bg-white p-3">
        <ChartHeading title="Overall audit results" />
        <OverallBarChart
          points={scoredHistory.map((point) => ({
            label: point.audit.auditDate.slice(0, 4),
            value: point.score.percent,
          }))}
        />
      </div>
      <div className="min-w-0 rounded-xl border border-line bg-white p-3">
        <ChartHeading title="Section A to I percentage scores" />
        <SectionLineChart
          labels={yearLabels}
          series={CHECKLIST_SECTIONS.map((section, index) => ({
            label: section.id,
            colour: SECTION_LINE_COLOURS[index] ?? '#1B2A3A',
            values: scoredHistory.map((point) => {
              const sectionScore = point.score.sections.find((entry) => entry.sectionId === section.id);
              if (!sectionScore || !sectionScore.maxScore) return 0;
              return Math.round((sectionScore.weightedScore / sectionScore.maxScore) * 1000) / 10;
            }),
          }))}
        />
      </div>
    </div>
  );
}
