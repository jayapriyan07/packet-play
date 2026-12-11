import { getGamePlugin } from './games/registry';
import { normalizeGameId } from './packet';

export interface RoomInviteLinkParams {
  gameId: string;
  gameTypeId?: string;
  roomType?: 'open' | 'private';
}

export interface RoomInviteSharePayload {
  url: string;
  title: string;
  text: string;
}

export interface ParsedRoomInvite {
  gameId: string;
  gameTypeId?: string;
  roomType?: 'open' | 'private';
}

function normalizeShareableOrigin(origin: string): string {
  try {
    const parsed = new URL(origin);
    if (parsed.hostname.startsWith('ais-dev-') && parsed.hostname.endsWith('.run.app')) {
      parsed.hostname = `ais-pre-${parsed.hostname.slice('ais-dev-'.length)}`;
      return parsed.origin;
    }
    return parsed.origin;
  } catch {
    return origin;
  }
}

function getBaseInviteOriginAndPath(): string {
  if (typeof window === 'undefined') {
    return 'https://friends-offline.local/';
  }
  const { origin, pathname, href } = window.location;
  if (origin && origin !== 'null' && (origin.startsWith('http://') || origin.startsWith('https://'))) {
    const shareableOrigin = normalizeShareableOrigin(origin);
    return new URL(pathname || '/', shareableOrigin).toString();
  }
  return href.split('?')[0].split('#')[0] || '/';
}

/**
 * Builds a unique shareable invitation URL for any room across all games.
 * Private room passcodes are intentionally never included in the URL.
 */
export function buildRoomInviteUrl(params: RoomInviteLinkParams): string {
  const cleanId = normalizeGameId(params.gameId);
  const base = getBaseInviteOriginAndPath();
  const query = new URLSearchParams();
  if (cleanId) {
    query.set('invite', cleanId);
  }
  if (params.gameTypeId && getGamePlugin(params.gameTypeId)) {
    query.set('game', params.gameTypeId);
  }
  if (params.roomType === 'private') {
    query.set('room', 'private');
  }
  const qs = query.toString();
  return qs ? `${base}?${qs}` : base;
}

export function buildRoomInviteSharePayload(
  params: RoomInviteLinkParams & { gameName?: string }
): RoomInviteSharePayload {
  const cleanId = normalizeGameId(params.gameId);
  const url = buildRoomInviteUrl(params);
  const gameLabel = params.gameName || getGamePlugin(params.gameTypeId ?? '')?.name || 'Offline Game';
  const title = `Join ${gameLabel} (#${cleanId})`;
  const text =
    params.roomType === 'private'
      ? `Join my private ${gameLabel} room (#${cleanId})! Ask me for the passcode separately.`
      : `Join my ${gameLabel} room (#${cleanId})!`;
  return { url, title, text };
}

/**
 * Parses an incoming invitation URL or query string (?invite=...&game=...&room=...).
 * Returns null if the input does not contain a valid invite query parameter.
 */
export function parseRoomInviteInput(raw: string): ParsedRoomInvite | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let searchStr = '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const parsedUrl = new URL(trimmed);
      searchStr = parsedUrl.search;
    } else if (trimmed.startsWith('?')) {
      searchStr = trimmed;
    } else if (trimmed.includes('invite=') || trimmed.includes('join=')) {
      const qIndex = trimmed.indexOf('?');
      searchStr = qIndex >= 0 ? trimmed.slice(qIndex) : `?${trimmed}`;
    } else {
      return null;
    }
  } catch {
    return null;
  }

  const params = new URLSearchParams(searchStr);
  const rawCode = params.get('invite') ?? params.get('join') ?? '';
  const cleanId = normalizeGameId(rawCode);
  if (!cleanId || cleanId.length < 2 || cleanId.length > 12) {
    return null;
  }

  const rawGame = (params.get('game') ?? '').trim();
  const gameTypeId = rawGame && getGamePlugin(rawGame) ? rawGame : undefined;

  const rawRoom = (params.get('room') ?? '').trim().toLowerCase();
  const roomType: 'open' | 'private' | undefined =
    rawRoom === 'private' ? 'private' : rawRoom === 'open' ? 'open' : undefined;

  return {
    gameId: cleanId,
    gameTypeId,
    roomType,
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }

  return false;
}

export async function shareRoomInvite(
  payload: RoomInviteSharePayload
): Promise<'shared' | 'copied' | 'cancelled' | 'error'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to clipboard copy if share API is blocked or fails
    }
  }

  const copied = await copyTextToClipboard(payload.url);
  return copied ? 'copied' : 'error';
}
