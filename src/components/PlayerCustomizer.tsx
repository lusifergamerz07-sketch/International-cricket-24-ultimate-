import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Save } from 'lucide-react';
import * as THREE from 'three';
import { INTERNATIONAL_TEAMS, getTeamById } from '../game/teams';
import { drawPlayerFaceTexture } from '../game/faceRenderer';
import type { BeardStyle, HairStyle, PlayerProfile, PlayerRole } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';
import { detectSoftwareGL } from '../engine/StadiumScene';

interface PlayerCustomizerProps {
  player: PlayerProfile;
  onSave: (updated: PlayerProfile) => void;
  onBack: () => void;
}

const SKIN_TONES = ['#f3d4bc', '#e5b898', '#d29a6b', '#c68b59', '#b57b4e', '#8c5a37', '#6b4125'];
const HAIR_COLORS = ['#111010', '#1f1814', '#3c2b1e', '#6f5232', '#9c7844', '#52525b'];
const HAIR_STYLES: HairStyle[] = ['fade', 'short', 'curly', 'spikes', 'buzz', 'long', 'turban'];
const BEARD_STYLES: BeardStyle[] = ['clean', 'stubble', 'trimmed', 'full', 'goatee', 'mustache'];

export function PlayerCustomizer({ player, onSave, onBack }: PlayerCustomizerProps) {
  const [draft, setDraft] = useState<PlayerProfile>(player);
  const [savedNotice, setSavedNotice] = useState(false);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<{ jerseyMat: THREE.MeshStandardMaterial; headMat: THREE.MeshStandardMaterial; accentMat: THREE.MeshStandardMaterial } | null>(null);
  const team = getTeamById(draft.teamId);

  // Mount lightweight rotating 3D player preview studio
  useEffect(() => {
    const container = previewRef.current;
    if (!container) return;
    const isSoftwareGl = detectSoftwareGL();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#091322');

    const camera = new THREE.PerspectiveCamera(36, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 40);
    camera.position.set(0, 1.45, 3.8);
    camera.lookAt(0, 1.15, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 380, container.clientHeight || 420);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight('#bae6fd', '#1e293b', 1.1));
    const key = new THREE.DirectionalLight('#fff7ed', 2.0);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#38bdf8', 0.9);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // Podium
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 1.0, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.35 })
    );
    podium.position.y = -0.07;
    scene.add(podium);

    const group = new THREE.Group();
    const jerseyMat = new THREE.MeshStandardMaterial({ color: team.primaryColor, roughness: 0.6 });
    const accentMat = new THREE.MeshStandardMaterial({ color: team.accentColor, roughness: 0.45 });
    const headMat = new THREE.MeshStandardMaterial({ roughness: 0.55 });
    const padMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const batMat = new THREE.MeshStandardMaterial({ color: '#e6c28b', roughness: 0.48 });

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.27), jerseyMat);
    chest.position.y = 1.28;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.28), accentMat);
    stripe.position.y = 1.44;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 18), headMat);
    head.position.y = 1.82;
    head.rotation.y = -Math.PI / 2;

    const lLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.92, 12), padMat);
    lLeg.position.set(-0.14, 0.48, 0);
    const rLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.92, 12), padMat);
    rLeg.position.set(0.14, 0.48, 0);

    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.6, 10), jerseyMat);
    lArm.position.set(-0.34, 1.24, 0);
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.6, 10), jerseyMat);
    rArm.position.set(0.34, 1.24, 0);

    const bat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.045), batMat);
    bat.position.set(0.42, 0.72, 0.14);
    bat.rotation.z = -0.18;

    group.add(chest, stripe, head, lLeg, rLeg, lArm, rArm, bat);
    scene.add(group);
    rigRef.current = { jerseyMat, headMat, accentMat };

    let raf = 0;
    let disposed = false;
    let angle = 0;
    const render = () => {
      if (disposed) return;
      angle += 0.012;
      group.rotation.y = Math.sin(angle) * 0.55;
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        raf = window.setTimeout(render, 120);
      } else {
        raf = requestAnimationFrame(render);
      }
    };
    render();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(raf);
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live update 3D face texture & jersey colors on edit
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.jerseyMat.color.set(team.primaryColor);
    rig.accentMat.color.set(team.accentColor);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    drawPlayerFaceTexture(c, draft.face, team.primaryColor, team.accentColor, 'headUV');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    rig.headMat.map?.dispose();
    rig.headMat.map = tex;
    rig.headMat.needsUpdate = true;
  }, [draft.face, team.primaryColor, team.accentColor]);

  const handleSave = () => {
    const parts = draft.name.trim().split(' ');
    const shortName = parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : draft.name.trim() || 'Player';
    onSave({ ...draft, shortName });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[#06090f] text-slate-100">
      <header className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10 bg-[#070d17]">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-slate-300 hover:text-white">
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <h1 className="font-display font-extrabold text-2xl tracking-wide text-white">
          Player Customizer
        </h1>
        <button
          onClick={handleSave}
          className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{savedNotice ? 'Saved!' : 'Save Player'}</span>
        </button>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Left: Live 3D Studio + Portrait Preview */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="rounded-xl overflow-hidden border border-white/15 bg-[#091322] h-[380px]" ref={previewRef} />

          <div className="flex items-center gap-4 p-4 rounded-xl bg-[#0b1322] border border-white/10">
            <PlayerAvatar
              face={draft.face}
              jerseyColor={team.primaryColor}
              accentColor={team.accentColor}
              size={76}
            />
            <div>
              <div className="font-display font-extrabold text-2xl text-white leading-tight">
                {draft.name || 'Your Player'}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {draft.country} · #{draft.jerseyNumber} · {draft.batHand}
              </div>
              <div className="text-xs font-mono-num text-emerald-300 mt-1">
                BAT {draft.batRating} · BOWL {draft.bowlRating} · FLD {draft.fieldRating}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Identity, Kit & Face Controls */}
        <div className="lg:col-span-3 space-y-6 bg-[#0b1322] border border-white/10 rounded-xl p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Player Name</label>
              <input
                type="text"
                maxLength={26}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">National Team</label>
              <select
                value={draft.teamId}
                onChange={(e) => {
                  const t = getTeamById(e.target.value);
                  setDraft({ ...draft, teamId: t.id, country: t.name });
                }}
                className="w-full px-3 py-2.5 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white"
              >
                {INTERNATIONAL_TEAMS.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Role</label>
              <select
                value={draft.role}
                onChange={(e) => setDraft({ ...draft, role: e.target.value as PlayerRole })}
                className="w-full px-3 py-2.5 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white"
              >
                <option value="BATTER">Batter</option>
                <option value="ALL_ROUNDER">All-Rounder</option>
                <option value="FAST_BOWLER">Fast Bowler</option>
                <option value="SPINNER">Spinner</option>
                <option value="KEEPER">Wicket-Keeper</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">Batting Hand</label>
                <select
                  value={draft.batHand}
                  onChange={(e) => setDraft({ ...draft, batHand: e.target.value as 'RHB' | 'LHB' })}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white"
                >
                  <option value="RHB">Right Hand</option>
                  <option value="LHB">Left Hand</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">Jersey #</label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={draft.jerseyNumber}
                  onChange={(e) => setDraft({ ...draft, jerseyNumber: Math.max(1, Math.min(99, Number(e.target.value) || 7)) })}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#060c16] border border-white/15 text-sm text-white font-mono-num"
                />
              </div>
            </div>
          </div>

          {/* Face Likeness Controls */}
          <div className="border-t border-white/10 pt-5 space-y-4">
            <h2 className="font-display font-bold text-xl text-amber-300">Face &amp; Appearance</h2>

            <div>
              <label className="block text-xs text-slate-400 mb-2">Skin Tone</label>
              <div className="flex flex-wrap gap-2.5">
                {SKIN_TONES.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setDraft({ ...draft, face: { ...draft.face, skinTone: hex } })}
                    className={`w-9 h-9 rounded-full border-2 transition-transform ${
                      draft.face.skinTone === hex ? 'border-emerald-400 scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-2">Hair Color</label>
              <div className="flex flex-wrap gap-2.5">
                {HAIR_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setDraft({ ...draft, face: { ...draft.face, hairColor: hex } })}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      draft.face.hairColor === hex ? 'border-amber-400 scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-2">Hair Style</label>
                <div className="flex flex-wrap gap-1.5">
                  {HAIR_STYLES.map((hs) => (
                    <button
                      key={hs}
                      onClick={() => setDraft({ ...draft, face: { ...draft.face, hairStyle: hs } })}
                      className={`px-3 py-1.5 rounded text-xs font-semibold capitalize border ${
                        draft.face.hairStyle === hs
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : 'bg-[#060c16] text-slate-300 border-white/15'
                      }`}
                    >
                      {hs}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-2">Beard / Facial Hair</label>
                <div className="flex flex-wrap gap-1.5">
                  {BEARD_STYLES.map((bs) => (
                    <button
                      key={bs}
                      onClick={() => setDraft({ ...draft, face: { ...draft.face, beardStyle: bs } })}
                      className={`px-3 py-1.5 rounded text-xs font-semibold capitalize border ${
                        draft.face.beardStyle === bs
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-[#060c16] text-slate-300 border-white/15'
                      }`}
                    >
                      {bs}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Skill Sliders */}
          <div className="border-t border-white/10 pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Batting Rating</span>
                <span className="font-mono-num text-emerald-300 font-bold">{draft.batRating}</span>
              </div>
              <input
                type="range"
                min={50}
                max={99}
                value={draft.batRating}
                onChange={(e) => setDraft({ ...draft, batRating: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Bowling Rating</span>
                <span className="font-mono-num text-amber-300 font-bold">{draft.bowlRating}</span>
              </div>
              <input
                type="range"
                min={40}
                max={99}
                value={draft.bowlRating}
                onChange={(e) => setDraft({ ...draft, bowlRating: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
