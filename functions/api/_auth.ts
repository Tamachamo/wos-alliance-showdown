export interface Env {
  DB: D1Database;
  APP_PASSCODE?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

export const DEFAULT_PASSCODE = '4838';

export function getExpectedPasscode(env: Env): string {
  const configured = env.APP_PASSCODE?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_PASSCODE;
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

export function requireAuth(request: Request, env: Env): Response | null {
  const passcode = request.headers.get('X-Passcode')?.trim() ?? '';
  const expected = getExpectedPasscode(env);
  if (!passcode || passcode !== expected) {
    return jsonResponse({ error: 'パスコードが正しくありません' }, 401);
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
