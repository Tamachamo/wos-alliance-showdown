import { Unit } from '../types';

/**
 * 実数（総力）を見やすい単位表記に整形する
 * - 1,000,000 未満: ○.○K
 * - 1,000,000 以上: ○.○M（自動切替）
 * - 1,000,000,000 以上: ○.○B（自動切替）
 */
export function formatPower(power: number): string {
  if (!Number.isFinite(power) || power <= 0) return '0.0K';
  if (power >= 999_950_000) {
    return `${(power / 1_000_000_000).toFixed(1)}B`;
  }
  if (power >= 999_950) {
    return `${(power / 1_000_000).toFixed(1)}M`;
  }
  return `${(power / 1_000).toFixed(1)}K`;
}

/**
 * 全角英数字・記号を半角に正規化
 */
export function normalizeHalfWidth(input: string): string {
  return input
    .replace(/[０-９Ａ-Ｚａ-ｚ．・，]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    .replace(/　/g, ' ');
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
 *  - "125400" / "125,400"
 *  - "たろう 125400" / "たろう, 125,400"
 *  - "たろう 125.4K" / "じろう 1.5M"（単位付きテキストの貼り付けにも対応）
 */
export function parseBulkUnitsText(text: string): ParsedImportLine[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  return lines.map((raw) => {
    const normalized = normalizeHalfWidth(raw).trim();

    // 1) 区切り文字あり（または数値のみ行）を優先マッチ
    // 2) 区切りなし（例: "たろう125400"）にフォールバック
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
