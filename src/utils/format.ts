import { Unit } from '../types';

/**
 * 実数（総力）をすべて K 単位（カンマ付き ○,○○○.○K）に整形する
 * 例: 125400 -> "125.4K" / 3004000 -> "3,004.0K" / 60120000 -> "60,120.0K"
 */
export function formatPower(power: number): string {
  if (!Number.isFinite(power) || power <= 0) return '0.0K';
  const valK = power / 1_000;
  return `${valK.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}K`;
}

/**
 * 全角英数字・記号を半角に正規化
 */
export function normalizeHalfWidth(input: string): string {
  return input
    .replace(/[０-９Ａ-Ｚａ-ｚ．・，]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    .replace(/ /g, ' ');
}

/**
 * 入力欄用：全角数字やカンマを取り除き、半角数字（整数）のみにする
 */
export function sanitizeNumericInput(input: string): string {
  return normalizeHalfWidth(input).replace(/[^0-9]/g, '');
}

export interface ParsedImportLine {
  raw: string;
  name: string;
  power: number;
  valid: boolean;
  error?: string;
}

/**
 * 改行区切りテキストから部隊一覧をパースする
 * 対応例:
 *  - "125400" / "125,400" / "3004000"
 *  - "たろう 125400" / "たろう, 3,004,000"
 *  - "たろう 3,004K" / "じろう 125.4K"
 */
export function parseBulkUnitsText(text: string): ParsedImportLine[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  return lines.map((raw) => {
    const normalized = normalizeHalfWidth(raw).trim();

    const match =
      normalized.match(
        /^(?:(.*?)[\s\t,]+)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*([kKmMbB])?$/
      ) ||
      normalized.match(
        /^(.*?)((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*([kKmMbB])?$/
      );

    if (!match) {
      return {
        raw,
        name: '',
        power: 0,
        valid: false,
        error: '数値を読み取れませんでした',
      };
    }

    const rawName = (match[1] ?? '').replace(/[\s,:\-：]+$/, '').trim();
    const numStr = (match[2] ?? '').replace(/,/g, '');
    const numVal = parseFloat(numStr);
    const unitToken = match[3]?.toUpperCase();

    let multiplier = 1;
    if (unitToken === 'K') multiplier = 1_000;
    else if (unitToken === 'M') multiplier = 1_000_000;
    else if (unitToken === 'B') multiplier = 1_000_000_000;

    const power = Math.round(numVal * multiplier);

    if (!Number.isFinite(power) || power <= 0) {
      return {
        raw,
        name: rawName,
        power: 0,
        valid: false,
        error: '総力は1以上の数値にしてください',
      };
    }

    return {
      raw,
      name: rawName,
      power,
      valid: true,
    };
  });
}

export function createUnit(name: string, power: number): Unit {
  return {
    id: crypto.randomUUID(),
    name: name.trim(),
    powerM: Math.round(power),
    preferredUnit: 'M',
  };
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ja-JP', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
