export interface Env {
  DB: D1Database;
  APP_PASSCODE?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

export interface AllianceRow {
  id: string;
  name: string;
  share_token: string;
  passcode: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type AuthResult =
  | { ok: true; mode: 'admin' }
  | { ok: true; mode: 'share'; alliance: AllianceRow }
  | { ok: false; response: Response };

export const DEFAULT_PASSCODE = '4838';

let schemaInitialized = false;

export function getExpectedPasscode(env: Env): string {
  const configured = env.APP_PASSCODE?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_PASSCODE;
}

export function generateShareToken(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * 既存のD1データベースを自動で複数同盟（箱）対応スキーマへマイグレーションする
 */
export async function ensureMultiAllianceSchema(db: D1Database): Promise<void> {
  if (schemaInitialized) return;

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS alliances (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        share_token TEXT NOT NULL UNIQUE,
        passcode TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY,
        alliance_id TEXT NOT NULL DEFAULT 'default',
        title TEXT NOT NULL,
        opponent_name TEXT NOT NULL DEFAULT '',
        ally_name TEXT NOT NULL DEFAULT '味方同盟',
        data_json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  const { results: roomCols } = await db.prepare('PRAGMA table_info(rooms)').all<{ name: string }>();
  const hasAllianceId = (roomCols ?? []).some((c) => c.name === 'alliance_id');
  if (!hasAllianceId) {
    try {
      await db
        .prepare("ALTER TABLE rooms ADD COLUMN alliance_id TEXT NOT NULL DEFAULT 'default'")
        .run();
    } catch {
      // 競合時にすでに追加済みなら無視
    }
  }

  await db
    .prepare(
      'CREATE INDEX IF NOT EXISTS idx_rooms_alliance_updated ON rooms(alliance_id, updated_at DESC)'
    )
    .run();

  const countRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM alliances')
    .first<{ cnt: number }>();

  if (!countRow || countRow.cnt === 0) {
    const token = generateShareToken();
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT OR IGNORE INTO alliances (id, name, share_token, passcode, sort_order, created_at, updated_at)
         VALUES ('default', 'メイン同盟', ?, '', 1, ?, ?)`
      )
      .bind(token, now, now)
      .run();
  }

  schemaInitialized = true;
}

/**
 * 管理者モード（X-Passcode）または 共有URLモード（X-Share-Token [+ X-Passcode]）を検証
 */
export async function resolveAuth(request: Request, env: Env): Promise<AuthResult> {
  await ensureMultiAllianceSchema(env.DB);

  const shareToken = request.headers.get('X-Share-Token')?.trim() ?? '';
  const passcode = request.headers.get('X-Passcode')?.trim() ?? '';

  if (shareToken) {
    const alliance = await env.DB.prepare('SELECT * FROM alliances WHERE share_token = ?')
      .bind(shareToken)
      .first<AllianceRow>();

    if (!alliance) {
      return {
        ok: false,
        response: jsonResponse(
          {
            error: '無効な共有URLです。管理者に最新のURLを確認してください。',
            invalidShare: true,
          },
          401
        ),
      };
    }

    if (alliance.passcode && passcode !== alliance.passcode) {
      return {
        ok: false,
        response: jsonResponse(
          {
            error: 'パスコードが正しくありません',
            requiresPasscode: true,
          },
          401
        ),
      };
    }

    return { ok: true, mode: 'share', alliance };
  }

  const expected = getExpectedPasscode(env);
  if (!passcode || passcode !== expected) {
    return {
      ok: false,
      response: jsonResponse({ error: 'パスコードが正しくありません' }, 401),
    };
  }

  return { ok: true, mode: 'admin' };
}

/**
 * 管理者専用API（箱の作成・編集・削除・一覧取得）向け認証
 */
export async function requireAdmin(request: Request, env: Env): Promise<Response | null> {
  const auth = await resolveAuth(request, env);
  if (!auth.ok) return auth.response;
  if (auth.mode !== 'admin') {
    return jsonResponse({ error: '管理者権限が必要です' }, 403);
  }
  return null;
}

export function createEmptyBoardJson(): string {
  return JSON.stringify({
    enemy: { left: [], center: [], right: [] },
    ally: { left: [], center: [], right: [] },
    enemyMultiplier: 1.0,
    sortMode: 'asc',
  });
}
