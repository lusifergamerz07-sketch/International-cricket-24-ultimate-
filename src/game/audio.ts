import type { CommentaryLang } from './types';

class StadiumAudioEngine {
  private ctx: AudioContext | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceStarted = false;
  public soundEnabled = true;
  public voiceEnabled = true;
  public lang: CommentaryLang = 'en';

  private ensureContext(): AudioContext | null {
    if (!this.soundEnabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public startAmbience() {
    if (!this.soundEnabled || this.ambienceStarted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 0.8;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.045;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    this.ambienceGain = gain;
    this.ambienceStarted = true;
  }

  public setSoundEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(enabled ? 0.045 : 0, this.ctx.currentTime, 0.1);
    }
  }

  public swellCrowd(intensity: 'mild' | 'four' | 'six' | 'wicket') {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = intensity === 'six' ? 3.2 : intensity === 'wicket' ? 2.6 : intensity === 'four' ? 2.2 : 1.1;
    const peak = intensity === 'six' ? 0.24 : intensity === 'wicket' ? 0.2 : intensity === 'four' ? 0.16 : 0.08;

    if (this.ambienceGain) {
      this.ambienceGain.gain.cancelScheduledValues(now);
      this.ambienceGain.gain.setValueAtTime(this.ambienceGain.gain.value, now);
      this.ambienceGain.gain.linearRampToValueAtTime(peak, now + 0.25);
      this.ambienceGain.gain.exponentialRampToValueAtTime(0.045, now + dur);
    } else {
      this.startAmbience();
    }

    // Add stadium horn / celebratory chord for big moments
    if (intensity === 'six' || intensity === 'wicket') {
      const notes = intensity === 'six' ? [261.6, 329.6, 392.0, 523.2] : [220, 261.6, 311.1];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = intensity === 'six' ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        g.gain.setValueAtTime(0.001, now + idx * 0.07);
        g.gain.linearRampToValueAtTime(intensity === 'six' ? 0.04 : 0.025, now + idx * 0.07 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.55);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.6);
      });
    }
  }

  public playBatCrack(quality: 'sweet' | 'good' | 'edge' | 'block') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = quality === 'edge' ? 'square' : 'triangle';

    const startFreq = quality === 'sweet' ? 1150 : quality === 'good' ? 880 : quality === 'edge' ? 1850 : 420;
    const vol = quality === 'sweet' ? 0.34 : quality === 'good' ? 0.22 : quality === 'edge' ? 0.14 : 0.12;
    const len = quality === 'sweet' ? 0.11 : 0.07;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + len);

    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + len);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + len + 0.02);

    // High transient wood snap
    const snapLen = Math.floor(ctx.sampleRate * 0.03);
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      snapData[i] = (Math.random() * 2 - 1) * (1 - i / snapLen);
    }
    const snap = ctx.createBufferSource();
    snap.buffer = snapBuf;
    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = 'highpass';
    snapFilter.frequency.value = quality === 'sweet' ? 1600 : 1000;
    const snapGain = ctx.createGain();
    snapGain.gain.value = vol * 0.8;
    snap.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(ctx.destination);
    snap.start(now);
  }

  public playBounce() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.06);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playStumpsCrash() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.04, 0.09, 0.15].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(520 + idx * 140, now + offset);
      osc.frequency.exponentialRampToValueAtTime(190, now + offset + 0.07);
      g.gain.setValueAtTime(0.16, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.08);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.09);
    });
  }

  public playFireworkBoom() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.35);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const g = ctx.createGain();
    g.gain.value = 0.22;
    src.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
  }

  public playDRSTone(type: 'appeal' | 'out' | 'not_out' | 'spike') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type === 'spike' ? 'sawtooth' : 'sine';
    if (type === 'appeal') {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.linearRampToValueAtTime(510, now + 0.22);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    } else if (type === 'out') {
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.linearRampToValueAtTime(140, now + 0.42);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    } else if (type === 'not_out') {
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.linearRampToValueAtTime(660, now + 0.26);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    } else {
      osc.frequency.setValueAtTime(1400, now);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    }
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  public playGavelBang() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(230, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.14);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playBidTick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public speak(text: string, langOverride?: CommentaryLang) {
    if (!this.voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const lang = langOverride ?? this.lang;
      const bcpMap: Record<CommentaryLang, string> = {
        en: 'en-GB',
        ur: 'ur-PK',
        hi: 'hi-IN',
        pa: 'pa-IN',
        es: 'es-ES',
      };
      utter.lang = bcpMap[lang] ?? 'en-GB';
      utter.rate = 1.06;
      utter.pitch = 1.02;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore synthesis errors in restricted environments
    }
  }
}

export const audioEngine = new StadiumAudioEngine();

export const COMMENTARY_PACKS: Record<
  CommentaryLang,
  {
    name: string;
    six: string[];
    four: string[];
    single: string[];
    dot: string[];
    wicket: string[];
    lbwAppeal: string[];
    drsOverturned: string[];
    drsUpheld: string[];
    fifty: string[];
  }
> = {
  en: {
    name: 'English',
    six: [
      'Massive hit! That sailed straight into the second tier for SIX!',
      'Clean as a whistle! Launched high over long-on for a huge SIX!',
      'What a strike! The crowd goes wild as the ball clears the rope!',
    ],
    four: [
      'Glorious timing! Races across the turf to the boundary for FOUR!',
      'Cracked through the covers with authority — FOUR runs!',
      'Superb placement into the gap! No chance for the fielder!',
    ],
    single: [
      'Soft hands, smart rotation of the strike.',
      'Tucked away nicely into the gap for a quick run.',
      'Good running between the wickets to keep the scoreboard ticking.',
    ],
    dot: [
      'Solid defense right behind the line of the ball.',
      'Beat the outside edge! Superb delivery right in the channel.',
      'Tight bowling, played straight back to the fielder.',
    ],
    wicket: [
      'OUT! The stumps are shattered! What a breakthrough!',
      'Up goes the finger! Huge celebration from the fielding side!',
      'Caught cleanly! The stadium erupts on that big wicket!',
    ],
    lbwAppeal: ['Huge shout for LBW! The umpire is thinking closely!'],
    drsOverturned: ['Ball tracking confirms it — decision OVERTURNED!'],
    drsUpheld: ['Stays with the on-field umpire — decision UPHELD!'],
    fifty: ['Brilliant half-century! The bat goes up to the pavilion!'],
  },
  ur: {
    name: 'Urdu (Roman)',
    six: [
      'Shandaar chhakka! Ball sidha stadium ke bahar gayi!',
      'Kya zabardast shot hai! Crowd jhoom utha hai — Six!',
      'Laajawab timing! Ball hawa mein urti hui boundary ke paar!',
    ],
    four: [
      'Umda shot! Fielder ke paas koi mauka nahi — Chaar run!',
      'Kamaal ki cover drive! Tezi se rope ko chhoo gayi!',
      'Behtareen gap dhoondha aur chaar run haasil kiye!',
    ],
    single: [
      'Halkay haath se khela aur single mukammal kiya.',
      'Acha running between the wickets, strike rotate hui.',
      'Chalak batting, gap mein push karke run liya.',
    ],
    dot: [
      'Achi ball! Batter ne poori zimmedari se defend kiya.',
      'Kya behtareen line aur length thi, koi run nahi!',
      'Fielder ke haath mein sidha shot, dot ball.',
    ],
    wicket: [
      'OUT! Stumps bikhar gaye! Bowler ka shandaar jashn!',
      'Bara wicket gir gaya! Team khushi se jhoom rahi hai!',
      'Pakra gaya! Crowd mein zabardast shor!',
    ],
    lbwAppeal: ['LBW ki zor-daar appeal! Umpire ka faisla aham hoga!'],
    drsOverturned: ['DRS ke mutabiq faisla tabdeel kar diya gaya hai!'],
    drsUpheld: ['DRS complete! On-field umpire ka faisla barqarar hai!'],
    fifty: ['Shandaar nisf century! Balla utha kar pavilion ko salaam!'],
  },
  hi: {
    name: 'Hindi (Roman)',
    six: [
      'Kamaal ka chhakka! Ball seedha darshakon ke beech gayi!',
      'Zabardast power hitting! Lambaa six, stadium goonj utha!',
      'Balle ke bilkul beech se laga — aasman chhoota six!',
    ],
    four: [
      'Shandaar chauka! Gend goli ki tarah boundary ke paar!',
      'Classy shot! Cover region mein charon khane chit — Four!',
      'Bahut badhiya timing, fielder sirf dekhte reh gaye!',
    ],
    single: [
      'Aaram se gap mein khel kar ek run churaya.',
      'Smart batting, strike rotate karte hue aage badh rahe hain.',
      'Halki push aur tez daud kar run poora kiya.',
    ],
    dot: [
      'Acchi line par ball, seedha defend kiya.',
      'Koi run nahi, bowler ne dabav banaye rakha hai.',
      'Fielder maujood, dot ball.',
    ],
    wicket: [
      'OUT! Gilli ud gayi! Bowler ka dhamakedar celebration!',
      'Bada jhatka! Catch pakda gaya aur stadium jhoom utha!',
      'Wicket! Umpire ki ungli hawa mein uth gayi!',
    ],
    lbwAppeal: ['Zor ki LBW appeal! Kya review liya jayega?'],
    drsOverturned: ['Third umpire ne faisla badal diya hai!'],
    drsUpheld: ['On-field umpire ka faisla sahi saabit hua!'],
    fifty: ['Shaandaar ardhshatak! Bat utha kar abhivadan swikar kiya!'],
  },
  pa: {
    name: 'Punjabi',
    six: [
      'Balle balle! Ki ghaint chhakka maareya ae!',
      'Chak de phatte! Ball udd di hoyi stand vich ja diggi!',
    ],
    four: [
      'Wah ji wah! Chaukay naal khaata kholya!',
      'Kamaal di drive! Ball seedhi baad ton paar!',
    ],
    single: ['Aaram naal single lai lya, vadiya khed!', 'Gap vich maarke run kadh lya.'],
    dot: ['Vadiya ball, koi run nahi.', 'Mazboot defense, dot ball.'],
    wicket: ['OUT! Stumps khilar ditte bowler ne! Bhangra shuru!', 'Wadda wicket mill gaya!'],
    lbwAppeal: ['LBW di bhaari appeal hoyi ae!'],
    drsOverturned: ['Review kaamyab! Faisla badal ditta gaya!'],
    drsUpheld: ['Faisla ohi rahega jo umpire ne ditta!'],
    fifty: ['Shandaar 50! Balla chakk ke sab da dhanwaad!'],
  },
  es: {
    name: 'Spanish',
    six: [
      '¡Tremendo golpe! ¡La pelota se fue directo a la tribuna para SEIS!',
      '¡Qué potencia! ¡Seis carreras espectaculares!',
    ],
    four: [
      '¡Gran timing! ¡Corre hasta la cuerda para CUATRO!',
      '¡Directo al hueco! ¡Cuatro carreras magníficas!',
    ],
    single: ['Toque suave para sumar una carrera inteligente.', 'Buena corrida entre los wickets.'],
    dot: ['Defensa sólida, sin carreras.', 'Gran lanzamiento, bola muerta.'],
    wicket: ['¡OUT! ¡Los postes han caído! ¡Gran wicket!', '¡Atrapado! ¡El estadio estalla!'],
    lbwAppeal: ['¡Fuerte reclamo de LBW!'],
    drsOverturned: ['¡El DRS revierte la decisión del árbitro!'],
    drsUpheld: ['¡Se mantiene la decisión original!'],
    fifty: ['¡Brillante medio siglo! ¡Gran ovación!'],
  },
};

export function pickCommentary(
  lang: CommentaryLang,
  category: keyof Omit<(typeof COMMENTARY_PACKS)['en'], 'name'>
): string {
  const list = COMMENTARY_PACKS[lang][category];
  return list[Math.floor(Math.random() * list.length)];
}
