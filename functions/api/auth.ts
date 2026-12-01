import { Env, getExpectedPasscode, jsonResponse } from './_auth';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = (await request.json()) as { passcode?: string };
    const passcode = (body?.passcode ?? '').trim();
    const expected = getExpectedPasscode(env);
    if (passcode === expected) {
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ ok: false, error: 'パスコードが違います' }, 401);
  } catch {
    return jsonResponse({ ok: false, error: 'リクエスト形式が不正です' }, 400);
  }
};
