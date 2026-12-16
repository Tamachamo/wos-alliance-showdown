import { BoardData, LaneId, RoomDetail, RoomSummary } from '../types';

export class ApiError extends Error {
  status: number;
  conflict?: boolean;
  latestRoom?: RoomDetail;

  constructor(
    message: string,
    status: number,
    conflict?: boolean,
    latestRoom?: RoomDetail
  ) {
    super(message);
    this.status = status;
    this.conflict = conflict;
    this.latestRoom = latestRoom;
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
  passcode: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Passcode': passcode,
      ...(options.headers ?? {}),
    },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(
      data.error || `APIエラー (${res.status})`,
      res.status,
      data.conflict,
      data.room
    );
  }
  return data as T;
}

export async function verifyPasscode(passcode: string): Promise<boolean> {
  const res = await fetch('/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { ok?: boolean };
  return Boolean(data.ok);
}

export async function fetchRooms(passcode: string): Promise<RoomSummary[]> {
  const data = await request<{ rooms: RoomSummary[] }>('/api/rooms', passcode);
  return data.rooms;
}

export async function fetchRoomDetail(
  passcode: string,
  id: string
): Promise<RoomDetail> {
  const data = await request<{ room: RoomDetail }>(`/api/rooms/${id}`, passcode);
  return data.room;
}

export async function createRoom(
  passcode: string,
  payload: {
    title: string;
    opponent_name: string;
    ally_name: string;
    sourceRoomId?: string;
    copyMode?: 'none' | 'ally_only' | 'all';
  }
): Promise<RoomDetail> {
  const data = await request<{ room: RoomDetail }>('/api/rooms', passcode, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.room;
}

export async function updateRoom(
  passcode: string,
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
  const data = await request<{ room: RoomDetail }>(`/api/rooms/${id}`, passcode, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.room;
}

export async function deleteRoom(passcode: string, id: string): Promise<void> {
  await request<{ ok: boolean }>(`/api/rooms/${id}`, passcode, {
    method: 'DELETE',
  });
}

export async function analyzeScreenshot(
  passcode: string,
  imageBase64: string,
  mimeType: string
): Promise<OcrResponse> {
  return request<OcrResponse>('/api/ocr', passcode, {
    method: 'POST',
    body: JSON.stringify({ imageBase64, mimeType }),
  });
}
