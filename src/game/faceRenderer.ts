import type { PlayerFaceConfig } from './types';

function adjustColor(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (num & 255) + amount));
  return `rgb(${r},${g},${b})`;
}

/**
 * Draws a crisp realistic stylized studio portrait (also used as UV texture for 3D player heads!)
 */
export function drawPlayerFaceTexture(
  canvas: HTMLCanvasElement,
  face: PlayerFaceConfig,
  jerseyColor: string,
  accentColor: string,
  mode: 'portrait' | 'headUV' = 'portrait'
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  if (mode === 'headUV') {
    // Full skin wrap texture for 3D head sphere
    ctx.fillStyle = face.skinTone;
    ctx.fillRect(0, 0, w, h);

    // Subtle facial shading centered on +Z face region (u ~ 0.5)
    const cx = w * 0.5;
    const cy = h * 0.5;

    // Cheek warmth
    const cheek = ctx.createRadialGradient(cx - w * 0.12, cy + h * 0.04, 2, cx - w * 0.12, cy + h * 0.04, w * 0.12);
    cheek.addColorStop(0, 'rgba(180,70,55,0.22)');
    cheek.addColorStop(1, 'rgba(180,70,55,0)');
    ctx.fillStyle = cheek;
    ctx.fillRect(0, 0, w, h);

    const cheek2 = ctx.createRadialGradient(cx + w * 0.12, cy + h * 0.04, 2, cx + w * 0.12, cy + h * 0.04, w * 0.12);
    cheek2.addColorStop(0, 'rgba(180,70,55,0.22)');
    cheek2.addColorStop(1, 'rgba(180,70,55,0)');
    ctx.fillStyle = cheek2;
    ctx.fillRect(0, 0, w, h);

    // Beard shading on lower jaw
    if (face.beardStyle !== 'clean') {
      ctx.fillStyle = face.hairColor;
      ctx.globalAlpha = face.beardStyle === 'stubble' ? 0.35 : 0.85;
      ctx.beginPath();
      if (face.beardStyle === 'mustache') {
        ctx.ellipse(cx, cy + h * 0.09, w * 0.09, h * 0.025, 0, 0, Math.PI * 2);
      } else if (face.beardStyle === 'goatee') {
        ctx.ellipse(cx, cy + h * 0.18, w * 0.08, h * 0.08, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(cx, cy + h * 0.16, w * 0.19, h * 0.14, 0, 0, Math.PI);
        ctx.ellipse(cx, cy + h * 0.09, w * 0.08, h * 0.02, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Eyebrows
    ctx.strokeStyle = face.hairColor;
    ctx.lineWidth = Math.max(3, w * 0.022);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.14, cy - h * 0.08);
    ctx.quadraticCurveTo(cx - w * 0.09, cy - h * 0.11, cx - w * 0.04, cy - h * 0.08);
    ctx.moveTo(cx + w * 0.04, cy - h * 0.08);
    ctx.quadraticCurveTo(cx + w * 0.09, cy - h * 0.11, cx + w * 0.14, cy - h * 0.08);
    ctx.stroke();

    // Eyes
    const drawEye = (ex: number) => {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(ex, cy - h * 0.03, w * 0.042, h * 0.024, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = face.eyeColor;
      ctx.beginPath();
      ctx.arc(ex, cy - h * 0.03, w * 0.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(ex, cy - h * 0.03, w * 0.01, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + w * 0.008, cy - h * 0.036, w * 0.006, 0, Math.PI * 2);
      ctx.fill();
    };
    drawEye(cx - w * 0.085);
    drawEye(cx + w * 0.085);

    // Nose shadow
    ctx.strokeStyle = adjustColor(face.skinTone, -42);
    ctx.lineWidth = Math.max(2, w * 0.014);
    ctx.beginPath();
    ctx.moveTo(cx, cy - h * 0.04);
    ctx.lineTo(cx - w * 0.012, cy + h * 0.045);
    ctx.quadraticCurveTo(cx, cy + h * 0.06, cx + w * 0.02, cy + h * 0.045);
    ctx.stroke();

    // Lips
    ctx.fillStyle = adjustColor(face.skinTone, -52);
    ctx.beginPath();
    ctx.ellipse(cx, cy + h * 0.115, w * 0.055, h * 0.018, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hair cap across top & back
    if (face.hairStyle !== 'turban') {
      ctx.fillStyle = face.hairColor;
      ctx.fillRect(0, 0, w, h * 0.25);
      // Side fade temples
      ctx.globalAlpha = 0.72;
      ctx.fillRect(0, h * 0.25, w * 0.26, h * 0.45);
      ctx.fillRect(w * 0.74, h * 0.25, w * 0.26, h * 0.45);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = jerseyColor;
      ctx.fillRect(0, 0, w, h * 0.34);
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, h * 0.29, w, h * 0.05);
    }

    if (face.glasses) {
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = Math.max(2, w * 0.015);
      ctx.strokeRect(cx - w * 0.145, cy - h * 0.06, w * 0.115, h * 0.06);
      ctx.strokeRect(cx + w * 0.03, cy - h * 0.06, w * 0.115, h * 0.06);
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.03, cy - h * 0.035);
      ctx.lineTo(cx + w * 0.03, cy - h * 0.035);
      ctx.stroke();
    }
    return;
  }

  // Portrait Mode — Studio-lit athletic headshot
  ctx.clearRect(0, 0, w, h);

  // Dark broadcast studio background with team glow
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, adjustColor(jerseyColor, -40));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const rim = ctx.createRadialGradient(w * 0.5, h * 0.38, w * 0.05, w * 0.5, h * 0.38, w * 0.65);
  rim.addColorStop(0, `${accentColor}44`);
  rim.addColorStop(1, 'transparent');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const jawW = w * 0.215 * face.jawWidth;

  // Shoulders & Jersey
  ctx.fillStyle = jerseyColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h);
  ctx.quadraticCurveTo(w * 0.14, h * 0.72, cx - w * 0.11, h * 0.68);
  ctx.lineTo(cx + w * 0.11, h * 0.68);
  ctx.quadraticCurveTo(w * 0.86, h * 0.72, w * 0.92, h);
  ctx.closePath();
  ctx.fill();

  // Accent collar stripe
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = w * 0.032;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.11, h * 0.685);
  ctx.quadraticCurveTo(cx, h * 0.81, cx + w * 0.11, h * 0.685);
  ctx.stroke();

  // Neck
  const neckGrad = ctx.createLinearGradient(cx - w * 0.08, 0, cx + w * 0.08, 0);
  neckGrad.addColorStop(0, adjustColor(face.skinTone, -36));
  neckGrad.addColorStop(0.5, face.skinTone);
  neckGrad.addColorStop(1, adjustColor(face.skinTone, -28));
  ctx.fillStyle = neckGrad;
  ctx.fillRect(cx - w * 0.075, h * 0.56, w * 0.15, h * 0.18);

  // Neck shadow under chin
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, h * 0.59, w * 0.085, h * 0.032, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.fillStyle = adjustColor(face.skinTone, -20);
  ctx.beginPath();
  ctx.ellipse(cx - jawW * 0.98, h * 0.42, w * 0.035, h * 0.062, -0.1, 0, Math.PI * 2);
  ctx.ellipse(cx + jawW * 0.98, h * 0.42, w * 0.035, h * 0.062, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Sculpted Head
  const headGrad = ctx.createRadialGradient(cx - w * 0.06, h * 0.34, w * 0.04, cx, h * 0.41, jawW * 1.35);
  headGrad.addColorStop(0, adjustColor(face.skinTone, 22));
  headGrad.addColorStop(0.65, face.skinTone);
  headGrad.addColorStop(1, adjustColor(face.skinTone, -42));
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(cx, h * 0.41, jawW, h * 0.215, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle cheekbone highlights
  ctx.fillStyle = 'rgba(255,220,195,0.14)';
  ctx.beginPath();
  ctx.ellipse(cx - jawW * 0.48, h * 0.44, w * 0.048, h * 0.028, 0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + jawW * 0.48, h * 0.44, w * 0.048, h * 0.028, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Beard / Facial hair
  if (face.beardStyle !== 'clean') {
    ctx.fillStyle = face.hairColor;
    if (face.beardStyle === 'stubble') {
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.505, jawW * 0.88, h * 0.115, 0, 0, Math.PI);
      ctx.fill();
    } else if (face.beardStyle === 'mustache') {
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.495, w * 0.075, h * 0.018, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (face.beardStyle === 'goatee') {
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.555, w * 0.055, h * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.495, w * 0.06, h * 0.015, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (face.beardStyle === 'trimmed') {
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(cx - jawW * 0.88, h * 0.44);
      ctx.quadraticCurveTo(cx - jawW * 0.92, h * 0.61, cx, h * 0.625);
      ctx.quadraticCurveTo(cx + jawW * 0.92, h * 0.61, cx + jawW * 0.88, h * 0.44);
      ctx.quadraticCurveTo(cx + jawW * 0.62, h * 0.525, cx, h * 0.525);
      ctx.quadraticCurveTo(cx - jawW * 0.62, h * 0.525, cx - jawW * 0.88, h * 0.44);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.495, w * 0.065, h * 0.016, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // full
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(cx - jawW * 0.94, h * 0.42);
      ctx.quadraticCurveTo(cx - jawW * 1.0, h * 0.64, cx, h * 0.665);
      ctx.quadraticCurveTo(cx + jawW * 1.0, h * 0.64, cx + jawW * 0.94, h * 0.42);
      ctx.quadraticCurveTo(cx + jawW * 0.6, h * 0.52, cx, h * 0.52);
      ctx.quadraticCurveTo(cx - jawW * 0.6, h * 0.52, cx - jawW * 0.94, h * 0.42);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.495, w * 0.072, h * 0.018, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Eyebrows
  ctx.strokeStyle = face.hairColor;
  ctx.lineWidth = w * 0.02;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.13, h * 0.36);
  ctx.quadraticCurveTo(cx - w * 0.08, h * 0.335, cx - w * 0.032, h * 0.36);
  ctx.moveTo(cx + w * 0.032, h * 0.36);
  ctx.quadraticCurveTo(cx + w * 0.08, h * 0.335, cx + w * 0.13, h * 0.36);
  ctx.stroke();

  // Eyes
  const drawEye = (ex: number) => {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, h * 0.395, w * 0.039, h * 0.02, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = face.eyeColor;
    ctx.beginPath();
    ctx.arc(ex, h * 0.395, w * 0.018, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ex, h * 0.395, w * 0.009, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + w * 0.007, h * 0.39, w * 0.005, 0, Math.PI * 2);
    ctx.fill();
  };
  drawEye(cx - w * 0.08);
  drawEye(cx + w * 0.08);

  if (face.glasses) {
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = w * 0.014;
    ctx.strokeRect(cx - w * 0.135, h * 0.37, w * 0.105, h * 0.05);
    ctx.strokeRect(cx + w * 0.03, h * 0.37, w * 0.105, h * 0.05);
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.03, h * 0.395);
    ctx.lineTo(cx + w * 0.03, h * 0.395);
    ctx.stroke();
  }

  // Nose
  ctx.strokeStyle = adjustColor(face.skinTone, -42);
  ctx.lineWidth = w * 0.012;
  ctx.beginPath();
  ctx.moveTo(cx, h * 0.385);
  ctx.lineTo(cx - w * 0.012, h * 0.455);
  ctx.quadraticCurveTo(cx, h * 0.47, cx + w * 0.02, h * 0.455);
  ctx.stroke();

  // Confident mouth / lips
  ctx.fillStyle = adjustColor(face.skinTone, -58);
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.058, h * 0.52);
  ctx.quadraticCurveTo(cx, h * 0.548, cx + w * 0.058, h * 0.52);
  ctx.quadraticCurveTo(cx, h * 0.515, cx - w * 0.058, h * 0.52);
  ctx.fill();

  // Hair styles
  if (face.hairStyle === 'turban') {
    ctx.fillStyle = jerseyColor;
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.25, jawW * 1.15, h * 0.125, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(cx - jawW * 1.08, h * 0.28);
    ctx.quadraticCurveTo(cx, h * 0.22, cx + jawW * 1.08, h * 0.28);
    ctx.lineTo(cx + jawW * 1.02, h * 0.33);
    ctx.quadraticCurveTo(cx, h * 0.27, cx - jawW * 1.02, h * 0.33);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = face.hairColor;
    if (face.hairStyle === 'buzz') {
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.28, jawW * 0.98, h * 0.11, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (face.hairStyle === 'curly') {
      for (let i = -4; i <= 4; i++) {
        ctx.beginPath();
        ctx.arc(cx + i * (jawW * 0.21), h * 0.24 - (i % 2) * h * 0.02, w * 0.068, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (face.hairStyle === 'spikes') {
      ctx.beginPath();
      ctx.moveTo(cx - jawW * 0.95, h * 0.33);
      for (let i = -3; i <= 3; i++) {
        ctx.lineTo(cx + i * (jawW * 0.26), h * 0.16 - (i === 0 ? h * 0.03 : 0));
        ctx.lineTo(cx + (i + 0.5) * (jawW * 0.26), h * 0.25);
      }
      ctx.lineTo(cx + jawW * 0.95, h * 0.33);
      ctx.closePath();
      ctx.fill();
    } else if (face.hairStyle === 'long') {
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.27, jawW * 1.08, h * 0.14, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - jawW * 1.12, h * 0.27, jawW * 0.28, h * 0.33);
      ctx.fillRect(cx + jawW * 0.84, h * 0.27, jawW * 0.28, h * 0.33);
    } else {
      // fade or short
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.26, jawW * 1.02, h * 0.125, 0, Math.PI * 0.92, Math.PI * 2.08);
      ctx.fill();
      if (face.hairStyle === 'fade') {
        ctx.beginPath();
        ctx.moveTo(cx - jawW * 0.98, h * 0.26);
        ctx.lineTo(cx - jawW * 0.96, h * 0.39);
        ctx.lineTo(cx - jawW * 0.82, h * 0.32);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx + jawW * 0.98, h * 0.26);
        ctx.lineTo(cx + jawW * 0.96, h * 0.39);
        ctx.lineTo(cx + jawW * 0.82, h * 0.32);
        ctx.fill();
      }
    }
  }
}
