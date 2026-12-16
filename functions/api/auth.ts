import {
  AllianceRow,
  Env,
  ensureMultiAllianceSchema,
  getExpectedPasscode,
  jsonResponse,
} from './_auth';

/**
 * 共有URL (?share=xxx) の有効性と、パスコード要否を事前確認
 */
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    await ensureMultiAllianceSchema(env.DB);
    const url = new URL(request.url);
    const shareToken = (url.searchParams.get('share_token') ?? '').trim();

    if (!shareToken) {
      return jsonResponse({ valid: false, error: '共有トークンが指定されていません' }, 400);
    }

    const alliance = await env.DB.prepare(
      'SELECT id, name, passcode FROM alliances WHERE share_token = ?'
    )
      .bind(shareToken)
      .first<Pick<AllianceRow, 'id' | 'name' | 'passcode'>>();

    if (!alliance) {
      return jsonResponse(
        {
          valid: false,
          error: 'この共有URLは無効か、管理者によって再発行されています。',
        },
        404
      );
    }

    return jsonResponse({
      valid: true,
      alliance: {
        id: alliance.id,
        name: alliance.name,
        requiresPasscode: Boolean(alliance.passcode),
      },
    });
  } catch (err) {
    console.error('GET /api/auth error:', err);
    return jsonResponse({ valid: false, error: '共有URLの確認に失敗しました' }, 500);
  }
};

/**
 * 管理者パスコード、または共有箱の個別パスコードを検証
 */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    await ensureMultiAllianceSchema(env.DB);
    const body = (await request.json()) as { passcode?: string; shareToken?: string };
    const passcode = (body?.passcode ?? '').trim();
    const shareToken = (body?.shareToken ?? '').trim();

    if (shareToken) {
      const alliance = await env.DB.prepare(
        'SELECT id, name, passcode FROM alliances WHERE share_token = ?'
      )
        .bind(shareToken)
        .first<Pick<AllianceRow, 'id' | 'name' | 'passcode'>>();

      if (!alliance) {
        return jsonResponse({ ok: false, error: '無効な共有URLです' }, 404);
      }
      if (!alliance.passcode || passcode === alliance.passcode) {
        return jsonResponse({ ok: true });
      }
      return jsonResponse({ ok: false, error: 'パスコードが違います' }, 401);
    }

    const expected = getExpectedPasscode(env);
    if (passcode === expected) {
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ ok: false, error: 'パスコードが違います' }, 401);
  } catch {
    return jsonResponse({ ok: false, error: 'リクエスト形式が不正です' }, 400);
  }
};
