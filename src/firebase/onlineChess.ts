import { Chess } from 'chess.js';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ChessRoomData,
  PieceColor,
  PieceType,
  PromotionPiece,
} from '../types/chess';
import { db, handleFirestoreError, OperationType } from './client';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCodeInput(code: string): boolean {
  return ROOM_CODE_REGEX.test(code);
}

export function sanitizeDisplayName(user: User): string {
  const raw = user.displayName?.trim();
  if (raw && raw.length > 0) {
    return raw.slice(0, 40);
  }
  return 'Kesatria';
}

function buildInitialRoomPayload(
  roomId: string,
  user: User,
  isPublicMatch: boolean,
) {
  const initialFen = new Chess().fen();
  return {
    roomId,
    hostUid: user.uid,
    hostName: sanitizeDisplayName(user),
    guestUid: null,
    guestName: null,
    status: 'waiting' as const,
    isPublicMatch,
    fen: initialFen,
    turn: 'w' as const,
    moveCount: 0,
    lastMoveFrom: null,
    lastMoveTo: null,
    lastMovePiece: null,
    lastMoveCaptured: null,
    lastMovePromotion: null,
    winner: null,
    endReason: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function createRoom(
  user: User,
  isPublicMatch: boolean,
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const roomId = generateRoomCode();
    const roomRef = doc(db, 'rooms', roomId);
    try {
      const created = await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (snap.exists()) return false;
        tx.set(roomRef, buildInitialRoomPayload(roomId, user, isPublicMatch));
        return true;
      });
      if (created) return roomId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
    }
  }
  throw new Error('Gagal membuat kode room baru. Silakan coba lagi.');
}

export async function joinRoomByCode(
  user: User,
  rawCode: string,
): Promise<{ roomId: string; myColor: PieceColor }> {
  const roomId = normalizeRoomCode(rawCode);
  if (!isValidRoomCodeInput(roomId)) {
    throw new Error('Kode room harus terdiri dari 6 huruf atau angka.');
  }

  const roomRef = doc(db, 'rooms', roomId);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error(`Room "${roomId}" tidak ditemukan.`);
      }
      const data = snap.data() as ChessRoomData;

      // Rejoin if already a participant
      if (data.hostUid === user.uid) {
        return { roomId, myColor: 'w' as PieceColor };
      }
      if (data.guestUid === user.uid) {
        return { roomId, myColor: 'b' as PieceColor };
      }

      if (data.status !== 'waiting' || data.guestUid !== null) {
        throw new Error(`Room "${roomId}" sudah penuh atau sudah selesai.`);
      }

      tx.update(roomRef, {
        guestUid: user.uid,
        guestName: sanitizeDisplayName(user),
        status: 'playing',
        updatedAt: serverTimestamp(),
      });

      return { roomId, myColor: 'b' as PieceColor };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') ||
        error.message.includes('sudah penuh') ||
        error.message.includes('Kode room'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function findOrCreateQuickMatch(
  user: User,
): Promise<{ roomId: string; myColor: PieceColor }> {
  const roomsPath = 'rooms';
  try {
    const q = query(
      collection(db, roomsPath),
      where('status', '==', 'waiting'),
      where('isPublicMatch', '==', true),
      limit(10),
    );
    const snap = await getDocs(q);

    for (const candidate of snap.docs) {
      const data = candidate.data() as ChessRoomData;
      if (data.hostUid === user.uid) continue;

      const roomRef = doc(db, roomsPath, candidate.id);
      const joined = await runTransaction(db, async (tx) => {
        const fresh = await tx.get(roomRef);
        if (!fresh.exists()) return false;
        const freshData = fresh.data() as ChessRoomData;
        if (
          freshData.status !== 'waiting' ||
          freshData.guestUid !== null ||
          freshData.hostUid === user.uid
        ) {
          return false;
        }
        tx.update(roomRef, {
          guestUid: user.uid,
          guestName: sanitizeDisplayName(user),
          status: 'playing',
          updatedAt: serverTimestamp(),
        });
        return true;
      });

      if (joined) {
        return { roomId: candidate.id, myColor: 'b' };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, roomsPath);
  }

  // No open public match available right now — host a new waiting room
  const newRoomId = await createRoom(user, true);
  return { roomId: newRoomId, myColor: 'w' };
}

export async function submitOnlineMove(
  roomId: string,
  payload: {
    fen: string;
    turn: PieceColor;
    moveCount: number;
    lastMoveFrom: string;
    lastMoveTo: string;
    lastMovePiece: PieceType;
    lastMoveCaptured: string | null;
    lastMovePromotion: PromotionPiece | null;
    status: 'playing' | 'finished';
    winner: PieceColor | 'draw' | null;
    endReason: 'checkmate' | 'stalemate' | 'draw' | null;
  },
): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      fen: payload.fen.slice(0, 120),
      turn: payload.turn,
      moveCount: payload.moveCount,
      lastMoveFrom: payload.lastMoveFrom,
      lastMoveTo: payload.lastMoveTo,
      lastMovePiece: payload.lastMovePiece,
      lastMoveCaptured: payload.lastMoveCaptured,
      lastMovePromotion: payload.lastMovePromotion,
      status: payload.status,
      winner: payload.winner,
      endReason: payload.endReason,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resignOnlineMatch(
  roomId: string,
  myColor: PieceColor,
): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'finished',
      winner: myColor === 'w' ? 'b' : 'w',
      endReason: 'resign',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function abandonWaitingRoom(roomId: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'abandoned',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToRoom(
  roomId: string,
  onData: (room: ChessRoomData | null) => void,
): Unsubscribe {
  const path = `rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as ChessRoomData);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}
