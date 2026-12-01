import { Env, createEmptyBoardJson, jsonResponse, requireAuth } from '../_auth';

interface RoomRow {
  id: string;
  title: string;
  opponent_name: string;
  ally_name: string;
  data_json?: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const authError = requireAuth(request, env);
  if (authError) return authError;

  try {
    const { results } = await env.DB.prepare(
      `SELECT id, title, opponent_name, ally_name, version, created_at, updated_at
       FROM rooms
       ORDER BY updated_at DESC`
    ).all<RoomRow>();

    return jsonResponse({ rooms: results ?? [] });
  } catch (err) {
    console.error('GET /api/rooms error:', err);
    return jsonResponse({ error: 'ルーム一覧の取得に失敗しました（D1テーブル初期化を確認してください）' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const authError = requireAuth(request, env);
  if (authError) return authError;

  try {
    const body = (await request.json()) as {
      title?: string;
      opponent_name?: string;
      ally_name?: string;
      sourceRoomId?: string;
      copyMode?: 'none' | 'ally_only' | 'all';
    };

    const title = (body.title ?? '').trim() || `同盟争覇戦 ${new Date().toLocaleDateString('ja-JP')}`;
    const opponentName = (body.opponent_name ?? '').trim() || '相手同盟';
    const allyName = (body.ally_name ?? '').trim() || '味方同盟';

    let dataJson = createEmptyBoardJson();

    if (body.sourceRoomId && body.copyMode && body.copyMode !== 'none') {
      const source = await env.DB.prepare('SELECT data_json FROM rooms WHERE id = ?')
        .bind(body.sourceRoomId)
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
      `INSERT INTO rooms (id, title, opponent_name, ally_name, data_json, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
    )
      .bind(id, title, opponentName, allyName, dataJson, now, now)
      .run();

    return jsonResponse(
      {
        room: {
          id,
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
