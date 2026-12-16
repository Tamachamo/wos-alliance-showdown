import { Env, createEmptyBoardJson, jsonResponse, resolveAuth } from '../_auth';

interface RoomRow {
  id: string;
  alliance_id: string;
  title: string;
  opponent_name: string;
  ally_name: string;
  data_json?: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await resolveAuth(request, env);
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(request.url);
    const allianceId =
      auth.mode === 'share'
        ? auth.alliance.id
        : (url.searchParams.get('alliance_id') ?? 'default').trim() || 'default';

    const { results } = await env.DB.prepare(
      `SELECT id, alliance_id, title, opponent_name, ally_name, version, created_at, updated_at
       FROM rooms
       WHERE alliance_id = ?
       ORDER BY updated_at DESC`
    )
      .bind(allianceId)
      .all<RoomRow>();

    return jsonResponse({ rooms: results ?? [] });
  } catch (err) {
    console.error('GET /api/rooms error:', err);
    return jsonResponse(
      { error: 'ルーム一覧の取得に失敗しました（D1接続を確認してください）' },
      500
    );
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await resolveAuth(request, env);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      alliance_id?: string;
      title?: string;
      opponent_name?: string;
      ally_name?: string;
      sourceRoomId?: string;
      copyMode?: 'none' | 'ally_only' | 'all';
    };

    const allianceId =
      auth.mode === 'share'
        ? auth.alliance.id
        : (body.alliance_id ?? 'default').trim() || 'default';

    const title =
      (body.title ?? '').trim() || `同盟争覇戦 ${new Date().toLocaleDateString('ja-JP')}`;
    const opponentName = (body.opponent_name ?? '').trim() || '相手同盟';
    const allyName = (body.ally_name ?? '').trim() || '味方同盟';

    let dataJson = createEmptyBoardJson();

    if (body.sourceRoomId && body.copyMode && body.copyMode !== 'none') {
      const source = await env.DB.prepare(
        'SELECT data_json FROM rooms WHERE id = ? AND alliance_id = ?'
      )
        .bind(body.sourceRoomId, allianceId)
        .first<{ data_json: string }>();

      if (source?.data_json) {
        try {
          const parsed = JSON.parse(source.data_json);
          if (body.copyMode === 'ally_only') {
            dataJson = JSON.stringify({
              enemy: { left: [], center: [], right: [] },
              ally: parsed.ally ?? { left: [], center: [], right: [] },
              enemyMultiplier: parsed.enemyMultiplier ?? 1.0,
              sortMode: parsed.sortMode ?? 'asc',
            });
          } else if (body.copyMode === 'all') {
            dataJson = JSON.stringify(parsed);
          }
        } catch {
          dataJson = createEmptyBoardJson();
        }
      }
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO rooms (id, alliance_id, title, opponent_name, ally_name, data_json, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
      .bind(id, allianceId, title, opponentName, allyName, dataJson, now, now)
      .run();

    return jsonResponse(
      {
        room: {
          id,
          alliance_id: allianceId,
          title,
          opponent_name: opponentName,
          ally_name: allyName,
          data: JSON.parse(dataJson),
          version: 1,
          created_at: now,
          updated_at: now,
        },
      },
      201
    );
  } catch (err) {
    console.error('POST /api/rooms error:', err);
    return jsonResponse({ error: 'ルームの作成に失敗しました' }, 500);
  }
};
