import { Env, jsonResponse, resolveAuth } from '../_auth';

interface RoomFullRow {
  id: string;
  alliance_id: string;
  title: string;
  opponent_name: string;
  ally_name: string;
  data_json: string;
  version: number;
  created_at: string;
  updated_at: string;
}

function serializeRoom(row: RoomFullRow) {
  return {
    id: row.id,
    alliance_id: row.alliance_id,
    title: row.title,
    opponent_name: row.opponent_name,
    ally_name: row.ally_name,
    data: JSON.parse(row.data_json),
    version: row.version,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await resolveAuth(request, env);
  if (!auth.ok) return auth.response;

  const id = String(params.id ?? '');
  try {
    const row =
      auth.mode === 'share'
        ? await env.DB.prepare('SELECT * FROM rooms WHERE id = ? AND alliance_id = ?')
            .bind(id, auth.alliance.id)
            .first<RoomFullRow>()
        : await env.DB.prepare('SELECT * FROM rooms WHERE id = ?')
            .bind(id)
            .first<RoomFullRow>();

    if (!row) {
      return jsonResponse({ error: '指定されたルームが見つかりません' }, 404);
    }
    return jsonResponse({ room: serializeRoom(row) });
  } catch (err) {
    console.error('GET /api/rooms/:id error:', err);
    return jsonResponse({ error: 'ルームの取得に失敗しました' }, 500);
  }
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await resolveAuth(request, env);
  if (!auth.ok) return auth.response;

  const id = String(params.id ?? '');
  try {
    const body = (await request.json()) as {
      title?: string;
      opponent_name?: string;
      ally_name?: string;
      data?: unknown;
      expectedVersion?: number;
      force?: boolean;
    };

    const existing =
      auth.mode === 'share'
        ? await env.DB.prepare('SELECT * FROM rooms WHERE id = ? AND alliance_id = ?')
            .bind(id, auth.alliance.id)
            .first<RoomFullRow>()
        : await env.DB.prepare('SELECT * FROM rooms WHERE id = ?')
            .bind(id)
            .first<RoomFullRow>();

    if (!existing) {
      return jsonResponse({ error: '指定されたルームが見つかりません' }, 404);
    }

    if (
      !body.force &&
      typeof body.expectedVersion === 'number' &&
      existing.version !== body.expectedVersion
    ) {
      return jsonResponse(
        {
          error: '他のメンバーによって更新されています',
          conflict: true,
          room: serializeRoom(existing),
        },
        409
      );
    }

    const nextTitle =
      body.title !== undefined ? body.title.trim() || existing.title : existing.title;
    const nextOpponent =
      body.opponent_name !== undefined
        ? body.opponent_name.trim() || '相手同盟'
        : existing.opponent_name;
    const nextAlly =
      body.ally_name !== undefined ? body.ally_name.trim() || '味方同盟' : existing.ally_name;
    const nextDataJson =
      body.data !== undefined ? JSON.stringify(body.data) : existing.data_json;
    const nextVersion = existing.version + 1;
    const now = new Date().toISOString();

    await env.DB.prepare(
      `UPDATE rooms
       SET title = ?, opponent_name = ?, ally_name = ?, data_json = ?, version = ?, updated_at = ?
       WHERE id = ? AND alliance_id = ?`
    )
      .bind(
        nextTitle,
        nextOpponent,
        nextAlly,
        nextDataJson,
        nextVersion,
        now,
        id,
        existing.alliance_id
      )
      .run();

    return jsonResponse({
      room: {
        id,
        alliance_id: existing.alliance_id,
        title: nextTitle,
        opponent_name: nextOpponent,
        ally_name: nextAlly,
        data: JSON.parse(nextDataJson),
        version: nextVersion,
        created_at: existing.created_at,
        updated_at: now,
      },
    });
  } catch (err) {
    console.error('PUT /api/rooms/:id error:', err);
    return jsonResponse({ error: 'ルームの保存に失敗しました' }, 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await resolveAuth(request, env);
  if (!auth.ok) return auth.response;

  const id = String(params.id ?? '');
  try {
    if (auth.mode === 'share') {
      await env.DB.prepare('DELETE FROM rooms WHERE id = ? AND alliance_id = ?')
        .bind(id, auth.alliance.id)
        .run();
    } else {
      await env.DB.prepare('DELETE FROM rooms WHERE id = ?').bind(id).run();
    }
    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('DELETE /api/rooms/:id error:', err);
    return jsonResponse({ error: 'ルームの削除に失敗しました' }, 500);
  }
};
