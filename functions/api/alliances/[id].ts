import {
  AllianceRow,
  Env,
  ensureMultiAllianceSchema,
  generateShareToken,
  jsonResponse,
  requireAdmin,
} from '../_auth';

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  const adminError = await requireAdmin(request, env);
  if (adminError) return adminError;

  const id = String(params.id ?? '').trim();
  try {
    await ensureMultiAllianceSchema(env.DB);
    const existing = await env.DB.prepare('SELECT * FROM alliances WHERE id = ?')
      .bind(id)
      .first<AllianceRow>();

    if (!existing) {
      return jsonResponse({ error: '指定された同盟が見つかりません' }, 404);
    }

    const body = (await request.json()) as {
      name?: string;
      passcode?: string;
      regenerate_token?: boolean;
    };

    const nextName =
      body.name !== undefined ? body.name.trim() || existing.name : existing.name;

    let nextPasscode = existing.passcode;
    if (body.passcode !== undefined) {
      const cleaned = body.passcode.trim();
      if (cleaned && !/^\d{4}$/.test(cleaned)) {
        return jsonResponse(
          { error: 'パスコードは4桁の半角数字（または空欄）にしてください' },
          400
        );
      }
      nextPasscode = cleaned;
    }

    const nextToken = body.regenerate_token ? generateShareToken() : existing.share_token;
    const now = new Date().toISOString();

    await env.DB.prepare(
      `UPDATE alliances
       SET name = ?, share_token = ?, passcode = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(nextName, nextToken, nextPasscode, now, id)
      .run();

    const countRow = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM rooms WHERE alliance_id = ?'
    )
      .bind(id)
      .first<{ cnt: number }>();

    return jsonResponse({
      alliance: {
        ...existing,
        name: nextName,
        share_token: nextToken,
        passcode: nextPasscode,
        updated_at: now,
        room_count: countRow?.cnt ?? 0,
      },
    });
  } catch (err) {
    console.error('PUT /api/alliances/:id error:', err);
    return jsonResponse({ error: '同盟設定の更新に失敗しました' }, 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  const adminError = await requireAdmin(request, env);
  if (adminError) return adminError;

  const id = String(params.id ?? '').trim();
  try {
    await ensureMultiAllianceSchema(env.DB);
    const total = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM alliances').first<{
      cnt: number;
    }>();

    if (!total || total.cnt <= 1) {
      return jsonResponse({ error: '最後の1つの箱は削除できません' }, 400);
    }

    await env.DB.batch([
      env.DB.prepare('DELETE FROM rooms WHERE alliance_id = ?').bind(id),
      env.DB.prepare('DELETE FROM alliances WHERE id = ?').bind(id),
    ]);

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('DELETE /api/alliances/:id error:', err);
    return jsonResponse({ error: '同盟（箱）の削除に失敗しました' }, 500);
  }
};
