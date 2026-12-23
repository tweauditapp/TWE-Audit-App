import { useEffect, useRef } from 'react';
import { CHECKLIST_SECTIONS } from '../data/checklist';
import { drawBarChart, drawLineChart, SECTION_LINE_COLOURS } from '../lib/charts';
import type { CentreAuditPoint } from '../lib/history';

export function TrendCharts({ history }: { history: CentreAuditPoint[] }) {
  const barRef = useRef<HTMLCanvasElement>(null);
  const lineRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!history.length) return;
    const bar = drawBarChart(
      'Overall audit results',
      history.map((point) => ({
        label: point.audit.auditDate.slice(0, 4),
        value: point.score.percent,
      })),
      720,
      360,
    );
    const line = drawLineChart(
      'Section A to I percentage scores',
      history.map((point) => point.audit.auditDate.slice(0, 4)),
      CHECKLIST_SECTIONS.map((section, index) => ({
        label: section.id,
        colour: SECTION_LINE_COLOURS[index] ?? '#1B2A3A',
        values: history.map((point) => {
          const sectionScore = point.score.sections.find((entry) => entry.sectionId === section.id);
          if (!sectionScore) return 0;
          return Math.round((sectionScore.weightedScore / sectionScore.maxScore) * 1000) / 10;
        }),
      })),
      720,
      400,
    );
    const barTarget = barRef.current;
    const lineTarget = lineRef.current;
    if (barTarget) {
      barTarget.width = bar.width;
      barTarget.height = bar.height;
      barTarget.getContext('2d')?.drawImage(bar, 0, 0);
    }
    if (lineTarget) {
      lineTarget.width = line.width;
      lineTarget.height = line.height;
      lineTarget.getContext('2d')?.drawImage(line, 0, 0);
    }
  }, [history]);

  if (history.length === 0) {
    return <p className="text-sm text-muted">No earlier audits are on record for this centre yet.</p>;
  }

  return (
    <div className="grid gap-4">
      <canvas ref={barRef} className="h-auto w-full rounded-xl bg-white" aria-label="Overall audit results chart" />
      <canvas ref={lineRef} className="h-auto w-full rounded-xl bg-white" aria-label="Section percentage chart" />
    </div>
  );
}
