import { Env, jsonResponse, requireAuth } from './_auth';

const DEFAULT_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
];

interface ExtractedSideEntry {
  order: number | null;
  name: string;
  powerK: number | null;
  isCutOff: boolean;
}

interface ExtractedRow {
  ally: ExtractedSideEntry | null;
  enemy: ExtractedSideEntry | null;
}

interface OcrResultPayload {
  detectedLane: 'left' | 'center' | 'right' | null;
  rows: ExtractedRow[];
}

const EXTRACTION_PROMPT = `あなたはゲーム「ホワイトアウト・サバイバル（ホワサバ）」の同盟争覇戦「戦況」スクリーンショットを読み取る専門パーサーです。
添付画像から対戦カード一覧を正確に読み取り、指定のJSON形式のみを出力してください。

【画面構造のルール】
1. 画面上部に「左ルート」「中ルート」「右ルート」のタブがある場合、白背景で選択中になっているタブを detectedLane ("left" | "center" | "right") として返す。タブが写っていない場合は null。
2. 中央の「VS」を挟んで、左側（青い背景側）が味方（ally）、右側（赤い背景側）が相手（enemy）。
3. 各カードの左端・右端にある丸枠の中の数字が対戦順番（order：1〜20の整数）。
4. プレイヤーアイコンのすぐ下にプレイヤー名（name）、その下の拳アイコンの横に部隊戦力（powerK：画面に書かれているカンマ付きの数字からカンマを除いた数値。例: "3,004" -> 3004、"850" -> 850）。
5. プレイヤー名に含まれる特殊な装飾記号・絵文字・顔文字（例: u･ᴥ･u やクランタグ装飾など）は無視・省略して、読み取れる文字だけ残してよい。読めなければ空文字 ""。
6. 画面の上端または下端で見切れていて、番号（order）または部隊戦力（powerK）が完全に読み取れない側は isCutOff: true にし、推測で数値を補完しないこと。
7. 同じ番号が2行連続で表示されている場合（連戦）も、画像に写っている行を上からそのまま全て rows に出力すること（重複除外はアプリ側で行います）。

【出力JSONフォーマット（厳守・余計な説明文やMarkdownは一切出力しない）】
{
  "detectedLane": "left" | "center" | "right" | null,
  "rows": [
    {
      "ally": { "order": 1, "name": "プレイヤー名", "powerK": 3004, "isCutOff": false },
      "enemy": { "order": 1, "name": "相手名", "powerK": 2849, "isCutOff": false }
    }
  ]
}`;

function extractJsonText(raw: string): string {
  const cleaned = raw
    .replace(/<(think|thought)>[\s\S]*?<\/\1>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    return cleaned.slice(start, end + 1);
  }
  return cleaned;
}

function normalizeNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const num = parseFloat(val.replace(/,/g, '').replace(/[^0-9.]/g, ''));
    if (Number.isFinite(num)) return num;
  }
  return null;
}

function sanitizeSide(raw: unknown): ExtractedSideEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const orderNum = normalizeNumber(obj.order);
  const powerNum = normalizeNumber(obj.powerK);
  const order =
    orderNum !== null && orderNum >= 1 && orderNum <= 30
      ? Math.round(orderNum)
      : null;
  const powerK = powerNum !== null && powerNum > 0 ? Math.round(powerNum * 10) / 10 : null;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const isCutOff = Boolean(obj.isCutOff) || order === null || powerK === null;

  return { order, name, powerK, isCutOff };
}

function sanitizePayload(parsed: unknown): OcrResultPayload {
  if (!parsed || typeof parsed !== 'object') {
    return { detectedLane: null, rows: [] };
  }
  const obj = parsed as Record<string, unknown>;
  const lane =
    obj.detectedLane === 'left' ||
    obj.detectedLane === 'center' ||
    obj.detectedLane === 'right'
      ? obj.detectedLane
      : null;

  const rawRows = Array.isArray(obj.rows) ? obj.rows : [];
  const rows: ExtractedRow[] = rawRows.map((r) => {
    const rowObj = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
    return {
      ally: sanitizeSide(rowObj.ally),
      enemy: sanitizeSide(rowObj.enemy),
    };
  });

  return { detectedLane: lane, rows };
}

async function callGeminiVision(
  apiKey: string,
  model: string,
  imageBase64: string,
  mimeType: string
): Promise<OcrResultPayload> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: EXTRACTION_PROMPT },
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    },
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  if (!res.ok) {
    throw new Error(data?.error?.message || `Gemini APIエラー (HTTP ${res.status})`);
  }

  const rawText = (data?.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p?.text ?? '')
    .join('');

  if (!rawText.trim()) {
    throw new Error('Geminiからの応答が空でした');
  }

  const jsonStr = extractJsonText(rawText);
  const parsed = JSON.parse(jsonStr);
  return sanitizePayload(parsed);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const authError = requireAuth(request, env);
  if (authError) return authError;

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          'Cloudflare Pages の環境変数 GEMINI_API_KEY が設定されていません',
      },
      500
    );
  }

  try {
    const body = (await request.json()) as {
      imageBase64?: string;
      mimeType?: string;
    };

    const imageBase64 = (body?.imageBase64 ?? '').trim();
    const mimeType = (body?.mimeType ?? 'image/jpeg').trim();

    if (!imageBase64) {
      return jsonResponse({ error: '画像データが送信されていません' }, 400);
    }

    const customModel = env.GEMINI_MODEL?.trim();
    const candidates = customModel
      ? [customModel, ...DEFAULT_MODELS.filter((m) => m !== customModel)]
      : DEFAULT_MODELS;

    const errors: string[] = [];
    for (const model of candidates) {
      try {
        const result = await callGeminiVision(apiKey, model, imageBase64, mimeType);
        // 画像データは保存せず、解析結果のみ返却して即時破棄
        return jsonResponse({ ...result, model });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${model}: ${msg}`);
      }
    }

    return jsonResponse(
      { error: `画像解析に失敗しました (${errors.join(' / ')})` },
      502
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'リクエスト処理エラー';
    return jsonResponse({ error: msg }, 400);
  }
};
