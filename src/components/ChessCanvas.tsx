import { useEffect, useRef } from 'react';
import { ChessSceneController } from '../three/ChessSceneController';

interface ChessCanvasProps {
  onControllerReady: (controller: ChessSceneController) => void;
  onSquareClick: (square: string) => void;
}

export function ChessCanvas({
  onControllerReady,
  onSquareClick,
}: ChessCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onSquareClickRef = useRef(onSquareClick);
  const onReadyRef = useRef(onControllerReady);

  useEffect(() => {
    onSquareClickRef.current = onSquareClick;
  }, [onSquareClick]);

  useEffect(() => {
    onReadyRef.current = onControllerReady;
  }, [onControllerReady]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new ChessSceneController(container, (sq) => {
      onSquareClickRef.current(sq);
    });
    onReadyRef.current(controller);

    return () => {
      controller.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full overflow-hidden"
      aria-label="Papan Catur 3D"
    />
  );
}
