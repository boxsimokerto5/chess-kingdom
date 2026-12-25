export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type GameMode = 'ai' | 'local' | 'online';
export type AIDifficulty = 'easy' | 'medium' | 'hard';
export type CameraPreset = 'classic' | 'top' | 'cinematic' | 'black';
export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export interface ChessRoomData {
  roomId: string;
  hostUid: string;
  hostName: string;
  guestUid: string | null;
  guestName: string | null;
  status: 'waiting' | 'playing' | 'finished' | 'abandoned';
  isPublicMatch: boolean;
  fen: string;
  turn: PieceColor;
  moveCount: number;
  lastMoveFrom: string | null;
  lastMoveTo: string | null;
  lastMovePiece: PieceType | null;
  lastMoveCaptured: string | null;
  lastMovePromotion: PromotionPiece | null;
  winner: PieceColor | 'draw' | null;
  endReason: 'checkmate' | 'stalemate' | 'draw' | 'resign' | null;
}

export interface BoardPiece {
  id: string;
  type: PieceType;
  color: PieceColor;
  square: string;
}

export interface LegalTarget {
  to: string;
  isCapture: boolean;
  isCastle: boolean;
  isEnPassant: boolean;
  isPromotion: boolean;
}

export interface MoveAnimationEvent {
  from: string;
  to: string;
  pieceType: PieceType;
  pieceColor: PieceColor;
  capturedSquare?: string;
  capturedType?: PieceType;
  capturedColor?: PieceColor;
  rookFrom?: string;
  rookTo?: string;
  promotedTo?: PieceType;
  isCheck: boolean;
  isCheckmate: boolean;
}

export interface GameStatusInfo {
  turn: PieceColor;
  moveNumber: number;
  isCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  isStalemate: boolean;
  winner: PieceColor | 'draw' | null;
  lastMoveLabel: string | null;
  whiteAdvantage: number;
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
}

export const PIECE_LABELS_ID: Record<PieceType, string> = {
  k: 'Raja',
  q: 'Ratu',
  r: 'Benteng',
  b: 'Menteri',
  n: 'Kuda',
  p: 'Pion',
};
