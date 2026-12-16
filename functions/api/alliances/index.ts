import {
  AllianceRow,
  Env,
  ensureMultiAllianceSchema,
  generateShareToken,
  jsonResponse,
  requireAdmin,
} from '../_auth';

interface AllianceListRow extends AllianceRow {
  room_count: number;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const adminError = await requireAdmin(request, env);
  if (adminError) return adminError;

  try {
    await ensureMultiAllianceSchema(env.DB);
    const { results } = await env.DB.prepare(
      `SELECT
         a.id,
         a.name,
         a.share_token,
         a.passcode,
         a.sort_order,
         a.created_at,
         a.updated_at,
         (SELECT COUNT(*) FROM rooms r WHERE r.alliance_id = a.id) AS room_count
       FROM alliances a
       ORDER BY a.sort_order ASC, a.created_at ASC`
    ).all<AllianceListRow>();

    return jsonResponse({ alliances: results ?? [] });
  } catch (err) {
    console.error('GET /api/alliances error:', err);
    return jsonResponse({ error: '同盟（箱）一覧の取得に失敗しました' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const adminError = await requireAdmin(request, env);
  if (adminError) return adminError;

  try {
    await ensureMultiAllianceSchema(env.DB);
    const body = (await request.json()) as {
      name?: string;
      passcode?: string;
    };

    const name = (body?.name ?? '').trim();
    if (!name) {
      return jsonResponse({ error: '同盟名を入力してください' }, 400);
    }

    const passcode = (body?.passcode ?? '').trim();
    if (passcode && !/^\d{4}$/.test(passcode)) {
      return jsonResponse({ error: 'パスコードは4桁の半角数字（または空欄）にしてください' }, 400);
    }

    const maxRow = await env.DB.prepare(
      'SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM alliances'
    ).first<{ max_order: number }>();

    const id = `al_${generateShareToken().slice(0, 8)}`;
    const shareToken = generateShareToken();
    const sortOrder = (maxRow?.max_order ?? 0) + 1;
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO alliances (id, name, share_token, passcode, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, name, shareToken, passcode, sortOrder, now, now)
      .run();

    return jsonResponse(
      {
        alliance: {
          id,
          name,
          share_token: shareToken,
          passcode,
          sort_order: sortOrder,
          room_count: 0,
          created_at: now,
          updated_at: now,
        },
      },
      201
    );
  } catch (err) {
    console.error('POST /api/alliances error:', err);
    return jsonResponse({ error: '新しい同盟（箱）の作成に失敗しました' }, 500);
  }
};
