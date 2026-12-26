import { useEffect, useRef } from 'react';
import { drawPlayerFaceTexture } from '../game/faceRenderer';
import type { PlayerFaceConfig } from '../game/types';

interface PlayerAvatarProps {
  face: PlayerFaceConfig;
  jerseyColor: string;
  accentColor: string;
  size?: number;
  className?: string;
}

export function PlayerAvatar({
  face,
  jerseyColor,
  accentColor,
  size = 64,
  className = '',
}: PlayerAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawPlayerFaceTexture(canvas, face, jerseyColor, accentColor, 'portrait');
  }, [face, jerseyColor, accentColor]);

  return (
    <canvas
      ref={canvasRef}
      width={180}
      height={180}
      style={{ width: size, height: size }}
      className={`rounded-lg object-cover shrink-0 border border-white/15 bg-slate-900 ${className}`}
    />
  );
}
