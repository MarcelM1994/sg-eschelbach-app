/**
 * Rendert Matchday- und Ergebnis-Grafiken (1080×1350, Instagram-Hochformat 4:5) auf ein Canvas.
 */
import { config } from '../config';
import { matchOutcome, squadLabel } from './eventUtils';
import { formatDayMonth, formatTime, formatWeekdayLong } from './time';
import type { ClubEvent, PostType } from './types';

export const GRAPHIC_WIDTH = 1080;
export const GRAPHIC_HEIGHT = 1350;

export interface GraphicOptions {
  event: ClubEvent;
  type: Exclude<PostType, 'CUSTOM'>;
  clubLogo?: HTMLImageElement | null;
  opponentLogo?: HTMLImageElement | null;
  colors?: Partial<typeof config.colors>;
  headline?: string;
}

const FONT = '"Inter", "Helvetica Neue", Arial, sans-serif';

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous'; // nötig, damit das Canvas exportierbar bleibt
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bild konnte nicht geladen werden'));
    img.src = src;
  });
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight = 800, min = 24): number {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    s -= 2;
  } while (s > min);
  return s;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 2): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const rest = lines.slice(maxLines - 1).join(' ');
    return [...lines.slice(0, maxLines - 1), rest];
  }
  return lines;
}

function initials(name: string): string {
  const cleaned = name.replace(/\b(FC|SV|TSV|VfB|VfL|FV|SpVgg|TSG|SG|SC|TuS|FSV|II|2)\b/g, ' ').trim();
  const parts = (cleaned || name).split(/[\s-]+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
}

function drawShield(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, fill: string, stroke: string, label: string) {
  const w = size;
  const h = size * 1.15;
  const x = cx - w / 2;
  const y = cy - h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(x + w, y + h * 0.14);
  ctx.lineTo(x + w, y + h * 0.5);
  ctx.bezierCurveTo(x + w, y + h * 0.78, cx + w * 0.2, y + h * 0.93, cx, y + h);
  ctx.bezierCurveTo(cx - w * 0.2, y + h * 0.93, x, y + h * 0.78, x, y + h * 0.5);
  ctx.lineTo(x, y + h * 0.14);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = size * 0.05;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.fillStyle = stroke;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(size * (label.length > 2 ? 0.26 : 0.34))}px ${FONT}`;
  ctx.fillText(label, cx, cy + h * 0.02);
  ctx.restore();
}

function drawLogo(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, size: number) {
  const ratio = Math.min(size / img.width, size / img.height);
  const w = img.width * ratio;
  const h = img.height * ratio;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderGraphic(canvas: HTMLCanvasElement, opts: GraphicOptions) {
  const { event, type } = opts;
  const c = { ...config.colors, ...opts.colors };
  const W = GRAPHIC_WIDTH;
  const H = GRAPHIC_HEIGHT;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // --- Hintergrund ---
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, c.primary);
  bg.addColorStop(1, c.primaryDark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // diagonale Streifen
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#ffffff';
  for (let i = -H; i < W + H; i += 90) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 40, 0);
    ctx.lineTo(i + 40 - H * 0.6, H);
    ctx.lineTo(i - H * 0.6, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Akzent-Keil
  ctx.save();
  ctx.fillStyle = c.accent;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.72);
  ctx.lineTo(W, H * 0.6);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // --- Kopf ---
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = c.text;
  ctx.globalAlpha = 0.85;
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(config.clubName.toUpperCase(), W / 2, 110);
  ctx.globalAlpha = 1;

  const isResult = type === 'RESULT';
  const outcome = matchOutcome(event);
  const headline =
    opts.headline ??
    (isResult ? (outcome === 'W' ? 'SIEG!' : outcome === 'L' ? 'ENDSTAND' : outcome === 'D' ? 'REMIS' : 'ENDSTAND') : 'MATCHDAY');
  const hs = fitText(ctx, headline, W - 140, 168, 900);
  ctx.font = `900 ${hs}px ${FONT}`;
  ctx.fillStyle = c.highlight;
  ctx.fillText(headline, W / 2, 110 + hs * 0.95);

  const sub = [squadLabel(event.squad), event.competition].filter(Boolean).join('  ·  ').toUpperCase();
  ctx.font = `700 36px ${FONT}`;
  ctx.fillStyle = c.text;
  fitText(ctx, sub, W - 160, 36, 700);
  ctx.fillText(sub, W / 2, 110 + hs + 70);

  // --- Teams ---
  const ownLeft = event.is_home !== false;
  const homeName = ownLeft ? config.clubShortName : event.opponent ?? 'Gegner';
  const awayName = ownLeft ? event.opponent ?? 'Gegner' : config.clubShortName;
  const homeLogo = ownLeft ? opts.clubLogo : opts.opponentLogo;
  const awayLogo = ownLeft ? opts.opponentLogo : opts.clubLogo;
  const teamsY = 690;
  const logoSize = 260;
  const leftX = W * 0.24;
  const rightX = W * 0.76;

  const drawTeam = (x: number, name: string, logo: HTMLImageElement | null | undefined, own: boolean) => {
    if (logo) drawLogo(ctx, logo, x, teamsY, logoSize);
    else if (own) drawShield(ctx, x, teamsY, logoSize * 0.85, c.primary, '#ffffff', 'SGE');
    else drawShield(ctx, x, teamsY, logoSize * 0.85, '#ffffff', c.primaryDark, initials(name));
    ctx.fillStyle = c.text;
    ctx.textAlign = 'center';
    ctx.font = `800 44px ${FONT}`;
    const lines = wrapLines(ctx, name.toUpperCase(), 380, 2);
    lines.forEach((l, i) => {
      fitText(ctx, l, 400, 44, 800, 28);
      ctx.fillText(l, x, teamsY + logoSize * 0.72 + 30 + i * 50);
    });
  };
  drawTeam(leftX, homeName, homeLogo, ownLeft);
  drawTeam(rightX, awayName, awayLogo, !ownLeft);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isResult && event.home_score != null && event.away_score != null) {
    const score = `${event.home_score}:${event.away_score}`;
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, W / 2 - 150, teamsY - 95, 300, 190, 36);
    ctx.fill();
    ctx.fillStyle = c.primaryDark;
    const ss = fitText(ctx, score, 260, 150, 900);
    ctx.font = `900 ${ss}px ${FONT}`;
    ctx.fillText(score, W / 2, teamsY + 8);
  } else {
    ctx.fillStyle = c.highlight;
    ctx.font = `900 110px ${FONT}`;
    ctx.fillText('VS', W / 2, teamsY);
  }
  ctx.textBaseline = 'alphabetic';

  // --- Info-Box ---
  const boxY = 1010;
  const boxH = 220;
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  roundRect(ctx, 80, boxY, W - 160, boxH, 32);
  ctx.fill();

  ctx.fillStyle = c.primaryDark;
  ctx.textAlign = 'center';
  const dateLine = `${formatWeekdayLong(event.starts_at)}, ${formatDayMonth(event.starts_at)}`.toUpperCase();
  if (isResult) {
    ctx.font = `800 52px ${FONT}`;
    ctx.fillText(dateLine, W / 2, boxY + 92);
    ctx.font = `600 34px ${FONT}`;
    ctx.fillStyle = '#475569';
    const outcomeText = outcome === 'W' ? 'Drei Punkte für die SG! 💪' : outcome === 'D' ? 'Punkteteilung' : outcome === 'L' ? 'Kopf hoch – weiter geht’s!' : '';
    ctx.fillText(outcomeText || (event.is_home ? 'Heimspiel' : 'Auswärtsspiel'), W / 2, boxY + 160);
  } else {
    ctx.font = `800 52px ${FONT}`;
    ctx.fillText(dateLine, W / 2, boxY + 80);
    ctx.font = `900 64px ${FONT}`;
    ctx.fillStyle = c.primary;
    ctx.fillText(`ANSTOSS ${formatTime(event.starts_at)} UHR`, W / 2, boxY + 150);
    if (event.location) {
      ctx.font = `600 28px ${FONT}`;
      ctx.fillStyle = '#475569';
      const loc = `📍 ${event.location}`;
      fitText(ctx, loc, W - 220, 28, 600, 18);
      ctx.fillText(loc, W / 2, boxY + 198);
    }
  }

  // --- Fußzeile ---
  ctx.fillStyle = c.text;
  ctx.globalAlpha = 0.9;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(isResult ? '#SG2000Eschelbach' : event.is_home ? 'KOMMT VORBEI & UNTERSTÜTZT UNS!  #SG2000Eschelbach' : 'AUSWÄRTSSPIEL  ·  #SG2000Eschelbach', W / 2, H - 60);
  ctx.globalAlpha = 1;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export fehlgeschlagen'))), 'image/png'),
  );
}
