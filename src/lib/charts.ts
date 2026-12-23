export interface ChartSeriesPoint {
  label: string;
  value: number;
}

export interface LineSeries {
  label: string;
  colour: string;
  values: number[];
}

const NAVY = '#1B2A3A';
const TEAL = '#1F6F6A';
const MAROON = '#761512';
const GRID = '#D7DEE6';
const MUTED = '#5B6775';

function setupCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not draw the audit chart.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  return { canvas, ctx };
}

export function drawBarChart(
  title: string,
  points: ChartSeriesPoint[],
  width = 960,
  height = 480,
): HTMLCanvasElement {
  const { canvas, ctx } = setupCanvas(width, height);
  const pad = { top: 56, right: 28, bottom: 64, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  ctx.fillStyle = NAVY;
  ctx.font = 'bold 22px Segoe UI, Arial, sans-serif';
  ctx.fillText(title, pad.left, 34);

  ctx.strokeStyle = GRID;
  ctx.fillStyle = MUTED;
  ctx.font = '12px Segoe UI, Arial, sans-serif';
  for (let tick = 0; tick <= 100; tick += 20) {
    const y = pad.top + plotH - (tick / 100) * plotH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
    ctx.fillText(`${tick}%`, 12, y + 4);
  }

  const passY = pad.top + plotH - 0.8 * plotH;
  ctx.strokeStyle = MAROON;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(pad.left, passY);
  ctx.lineTo(pad.left + plotW, passY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = MAROON;
  ctx.fillText('80% pass mark', pad.left + plotW - 110, passY - 6);

  const slot = plotW / Math.max(points.length, 1);
  const barW = Math.min(72, slot * 0.55);
  points.forEach((point, index) => {
    const x = pad.left + slot * index + (slot - barW) / 2;
    const h = (Math.max(0, Math.min(100, point.value)) / 100) * plotH;
    const y = pad.top + plotH - h;
    ctx.fillStyle = point.value >= 80 ? TEAL : MAROON;
    ctx.fillRect(x, y, barW, h);
    ctx.fillStyle = NAVY;
    ctx.font = 'bold 13px Segoe UI, Arial, sans-serif';
    ctx.fillText(`${point.value}%`, x, y - 8);
    ctx.fillStyle = MUTED;
    ctx.font = '12px Segoe UI, Arial, sans-serif';
    ctx.fillText(point.label, x, pad.top + plotH + 24);
  });

  return canvas;
}

export function drawLineChart(
  title: string,
  labels: string[],
  series: LineSeries[],
  width = 960,
  height = 520,
): HTMLCanvasElement {
  const { canvas, ctx } = setupCanvas(width, height);
  const pad = { top: 56, right: 28, bottom: 88, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  ctx.fillStyle = NAVY;
  ctx.font = 'bold 22px Segoe UI, Arial, sans-serif';
  ctx.fillText(title, pad.left, 34);

  ctx.strokeStyle = GRID;
  ctx.fillStyle = MUTED;
  ctx.font = '12px Segoe UI, Arial, sans-serif';
  for (let tick = 0; tick <= 100; tick += 20) {
    const y = pad.top + plotH - (tick / 100) * plotH;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
    ctx.stroke();
    ctx.fillText(`${tick}%`, 12, y + 4);
  }

  const xFor = (index: number) =>
    pad.left + (labels.length <= 1 ? plotW / 2 : (index / (labels.length - 1)) * plotW);
  const yFor = (value: number) => pad.top + plotH - (Math.max(0, Math.min(100, value)) / 100) * plotH;

  labels.forEach((label, index) => {
    ctx.fillStyle = MUTED;
    ctx.fillText(label, xFor(index) - 16, pad.top + plotH + 24);
  });

  series.forEach((entry) => {
    ctx.strokeStyle = entry.colour;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    entry.values.forEach((value, index) => {
      const x = xFor(index);
      const y = yFor(value);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    entry.values.forEach((value, index) => {
      ctx.fillStyle = entry.colour;
      ctx.beginPath();
      ctx.arc(xFor(index), yFor(value), 4, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  series.forEach((entry, index) => {
    const col = index % 5;
    const row = Math.floor(index / 5);
    const x = pad.left + col * 170;
    const y = height - 36 + row * 16;
    ctx.fillStyle = entry.colour;
    ctx.fillRect(x, y - 8, 12, 12);
    ctx.fillStyle = NAVY;
    ctx.font = '12px Segoe UI, Arial, sans-serif';
    ctx.fillText(entry.label, x + 18, y + 2);
  });

  return canvas;
}

export async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not encode the chart image.');
  return new Uint8Array(await blob.arrayBuffer());
}

export const SECTION_LINE_COLOURS = [
  '#1B2A3A',
  '#761512',
  '#1F6F6A',
  '#C62828',
  '#D4A017',
  '#1F8A4C',
  '#3D5A80',
  '#E07A1F',
  '#5B6775',
];
