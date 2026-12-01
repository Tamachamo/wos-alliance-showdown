import { PowerUnit, Unit } from '../types';

/**
 * M単位の総力を見やすい文字列に整形する
 * 1000M以上は B (ビリオン) 表示、1000M未満は M (ミリオン) 表示
 */
export function formatPower(powerM: number): string {
  if (!Number.isFinite(powerM) || powerM <= 0) return '0M';
  if (powerM >= 1000) {
    const valB = powerM / 1000;
    const fixed = valB >= 100 ? valB.toFixed(1) : valB.toFixed(2);
    return `${trimTrailingZeros(fixed)}B`;
  }
  const fixed = powerM >= 100 ? powerM.toFixed(1) : powerM.toFixed(2);
  return `${trimTrailingZeros(fixed)}M`;
}

/**
 * 入力時の単位に合わせて数値を取得
 */
export function powerMToUnitValue(powerM: number, unit: PowerUnit): string {
  const val = unit === 'B' ? powerM / 1000 : powerM;
  return trimTrailingZeros(val.toFixed(3));
}

export function unitValueToPowerM(value: number, unit: PowerUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const raw = unit === 'B' ? value * 1000 : value;
  return Math.round(raw * 1000) / 1000;
}

function trimTrailingZeros(numStr: string): string {
  if (!numStr.includes('.')) return numStr;
  return numStr.replace(/\.?0+$/, '');
}

/**
 * 全角英数字・記号を半角に正規化
 */
export function normalizeHalfWidth(input: string): string {
  return input
    .replace(/[０-９Ａ-Ｚａ-ｚ．・，]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    .replace(/ /g, ' ')
    .replace(/,/g, '');
}

export interface ParsedImportLine {
  raw: string;
  name: string;
  powerM: number;
  preferredUnit: PowerUnit;
  valid: boolean;
  error?: string;
}

/**
 * 改行区切りテキストから部隊一覧をパースする
 * 対応例:
 *  - "たろう 120M" / "たろう 1.5B" / "たろう 120"
 *  - "120M" / "1.5b" / "85.5"
 *  - タブ区切り / カンマ区切り / スペース区切り
 */
export function parseBulkUnitsText(
  text: string,
  defaultUnit: PowerUnit
): ParsedImportLine[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  return lines.map((raw) => {
    const normalized = normalizeHalfWidth(raw).trim();
    // 末尾の数値(+任意単位M/B)を抽出。カンマ区切り・タブ区切り・スペース区切り対応
    const match = normalized.match(/^(.*?)(?:[\s\t,]+)?(\d+(?:\.\d+)?)\s*([mMbB])?$/);

    if (!match) {
      return {
        raw,
        name: '',
        powerM: 0,
        preferredUnit: defaultUnit,
        valid: false,
        error: '数値を読み取れませんでした',
      };
    }

    const rawName = (match[1] ?? '').replace(/[\s,:\-：]+$/, '').trim();
    const numVal = parseFloat(match[2]);
    const unitToken = match[3]?.toUpperCase() as PowerUnit | undefined;
    const unit: PowerUnit = unitToken === 'B' || unitToken === 'M' ? unitToken : defaultUnit;

    if (!Number.isFinite(numVal) || numVal <= 0) {
      return {
        raw,
        name: rawName,
        powerM: 0,
        preferredUnit: unit,
        valid: false,
        error: '総力は0より大きい数値にしてください',
      };
    }

    return {
      raw,
      name: rawName,
      powerM: unitValueToPowerM(numVal, unit),
      preferredUnit: unit,
      valid: true,
    };
  });
}

export function createUnit(name: string, powerM: number, preferredUnit: PowerUnit): Unit {
  return {
    id: crypto.randomUUID(),
    name: name.trim(),
    powerM: Math.round(powerM * 1000) / 1000,
    preferredUnit,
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
