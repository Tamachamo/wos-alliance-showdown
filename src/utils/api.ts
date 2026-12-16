import {
  AllianceSummary,
  AuthCredentials,
  BoardData,
  LaneId,
  RoomDetail,
  RoomSummary,
  ShareInfo,
} from '../types';

export class ApiError extends Error {
  status: number;
  conflict?: boolean;
  latestRoom?: RoomDetail;
  invalidShare?: boolean;

  constructor(
    message: string,
    status: number,
    conflict?: boolean,
    latestRoom?: RoomDetail,
    invalidShare?: boolean
  ) {
    super(message);
    this.status = status;
    this.conflict = conflict;
    this.latestRoom = latestRoom;
    this.invalidShare = invalidShare;
  }
}

export interface OcrSideEntry {
  order: number | null;
  name: string;
  powerK: number | null;
  isCutOff: boolean;
}

export interface OcrResponse {
  detectedLane: LaneId | null;
  rows: Array<{
    ally: OcrSideEntry | null;
    enemy: OcrSideEntry | null;
  }>;
  model?: string;
}

async function request<T>(
  path: string,
  auth: AuthCredentials,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.passcode) {
    headers['X-Passcode'] = auth.passcode;
  }
  if (auth.shareToken) {
    headers['X-Share-Token'] = auth.shareToken;
  }

  const res = await fetch(path, {
    ...options,
    headers: {
      ...headers,
      ...((options.headers as Record<string, string>) ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(
      data.error || `APIエラー (${res.status})`,
      res.status,
      data.conflict,
      data.room,
      data.invalidShare
    );
  }
  return data as T;
}

export async function checkShareToken(
  shareToken: string
): Promise<{ valid: boolean; alliance?: ShareInfo; error?: string }> {
  const res = await fetch(
    `/api/auth?share_token=${encodeURIComponent(shareToken)}`
  );
  const data = (await res.json().catch(() => ({}))) as {
    valid?: boolean;
    alliance?: ShareInfo;
    error?: string;
  };
  if (!res.ok || !data.valid || !data.alliance) {
    return {
      valid: false,
      error: data.error || '無効な共有URLです。管理者に最新のURLを確認してください。',
    };
  }
  return { valid: true, alliance: data.alliance };
}

export async function verifyPasscode(
  passcode: string,
  shareToken?: string
): Promise<boolean> {
  const res = await fetch('/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode, shareToken }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { ok?: boolean };
  return Boolean(data.ok);
}

// ===== 同盟（箱）管理API（管理者のみ） =====

export async function fetchAlliances(
  auth: AuthCredentials
): Promise<AllianceSummary[]> {
  const data = await request<{ alliances: AllianceSummary[] }>('/api/alliances', auth);
  return data.alliances;
}

export async function createAlliance(
  auth: AuthCredentials,
  payload: { name: string; passcode?: string }
): Promise<AllianceSummary> {
  const data = await request<{ alliance: AllianceSummary }>('/api/alliances', auth, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.alliance;
}

export async function updateAlliance(
  auth: AuthCredentials,
  id: string,
  payload: { name?: string; passcode?: string; regenerate_token?: boolean }
): Promise<AllianceSummary> {
  const data = await request<{ alliance: AllianceSummary }>(
    `/api/alliances/${encodeURIComponent(id)}`,
    auth,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  return data.alliance;
}

export async function deleteAlliance(
  auth: AuthCredentials,
  id: string
): Promise<void> {
  await request<{ ok: boolean }>(
    `/api/alliances/${encodeURIComponent(id)}`,
    auth,
    { method: 'DELETE' }
  );
}

// ===== 対戦ルームAPI =====

export async function fetchRooms(
  auth: AuthCredentials,
  allianceId?: string
): Promise<RoomSummary[]> {
  const query =
    !auth.shareToken && allianceId
      ? `?alliance_id=${encodeURIComponent(allianceId)}`
      : '';
  const data = await request<{ rooms: RoomSummary[] }>(`/api/rooms${query}`, auth);
  return data.rooms;
}

export async function fetchRoomDetail(
  auth: AuthCredentials,
  id: string
): Promise<RoomDetail> {
  const data = await request<{ room: RoomDetail }>(`/api/rooms/${id}`, auth);
  return data.room;
}

export async function createRoom(
  auth: AuthCredentials,
  payload: {
    alliance_id?: string;
    title: string;
    opponent_name: string;
    ally_name: string;
    sourceRoomId?: string;
    copyMode?: 'none' | 'ally_only' | 'all';
  }
): Promise<RoomDetail> {
  const data = await request<{ room: RoomDetail }>('/api/rooms', auth, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.room;
}

export async function updateRoom(
  auth: AuthCredentials,
  id: string,
  payload: {
    title?: string;
    opponent_name?: string;
    ally_name?: string;
    data?: BoardData;
    expectedVersion?: number;
    force?: boolean;
  }
): Promise<RoomDetail> {
  const data = await request<{ room: RoomDetail }>(`/api/rooms/${id}`, auth, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.room;
}

export async function deleteRoom(
  auth: AuthCredentials,
  id: string
): Promise<void> {
  await request<{ ok: boolean }>(`/api/rooms/${id}`, auth, {
    method: 'DELETE',
  });
}

// ===== スクショOCR API =====

export async function analyzeScreenshot(
  auth: AuthCredentials,
  imageBase64: string,
  mimeType: string
): Promise<OcrResponse> {
  return request<OcrResponse>('/api/ocr', auth, {
    method: 'POST',
    body: JSON.stringify({ imageBase64, mimeType }),
  });
}
