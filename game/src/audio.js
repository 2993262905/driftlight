// 全部声音都是 WebAudio 现场合成的：没有音频文件，离线也能响。
// 海浪、夜风、火堆噼啪是三条常驻环境声；采集、挥击、受伤是短促的一次性音效。

export function createSound() {
  let ctx = null;
  let master = null;
  let oceanGain = null;
  let windGain = null;
  let padGain = null;
  let noiseBuffer = null;
  let muted = false;
  let started = false;
  let fireTimer = 0;

  const makeNoise = () => {
    const length = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      // 低通一点，得到"呼——"的海浪底色而不是白噪音
      last = last * 0.86 + white * 0.14;
      data[i] = last * 3.2;
    }
    return buffer;
  };

  const loopNoise = (filterType, frequency, q, gainValue) => {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return gain;
  };

  const start = () => {
    if (started) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ctx = new Ctx();
    started = true;
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    noiseBuffer = makeNoise();
    oceanGain = loopNoise('lowpass', 480, 0.4, 0.075);
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 0.032;
    lfo.connect(lfoGain).connect(oceanGain.gain);
    lfo.start();
    windGain = loopNoise('bandpass', 760, 0.8, 0);
    padGain = ctx.createGain();
    padGain.gain.value = 0.0;
    padGain.connect(master);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.connect(padGain);
    [110, 164.81, 220, 329.6].forEach((freq, index) => {
      const osc = ctx.createOscillator();
      osc.type = index === 3 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.value = index === 3 ? 0.02 : 0.035;
      const detune = ctx.createGain();
      detune.gain.value = 0;
      osc.connect(gain).connect(filter);
      const drift = ctx.createOscillator();
      drift.frequency.value = 0.05 + index * 0.013;
      drift.connect(detune).connect(osc.detune);
      drift.start();
      osc.start();
    });
  };

  const tone = ({ freq = 440, to = freq, type = 'sine', dur = 0.18, gain = 0.12, delay = 0 }) => {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  };

  const burst = ({ dur = 0.16, frequency = 1200, q = 1, gain = 0.16, type = 'bandpass' }) => {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter).connect(env).connect(master);
    source.start(t0);
    source.stop(t0 + dur + 0.02);
  };

  const effects = {
    chop: () => {
      burst({ dur: 0.1, frequency: 900, q: 1.6, gain: 0.13 });
      tone({ freq: 190, to: 120, type: 'triangle', dur: 0.12, gain: 0.06 });
    },
    pick: () => {
      tone({ freq: 720, to: 980, type: 'sine', dur: 0.12, gain: 0.07 });
      tone({ freq: 1180, to: 1460, type: 'sine', dur: 0.1, gain: 0.035, delay: 0.05 });
    },
    craft: () => {
      tone({ freq: 420, to: 620, type: 'triangle', dur: 0.16, gain: 0.08 });
      tone({ freq: 620, to: 840, type: 'sine', dur: 0.18, gain: 0.05, delay: 0.1 });
    },
    place: () => {
      burst({ dur: 0.14, frequency: 420, q: 0.9, gain: 0.16 });
      tone({ freq: 130, to: 80, type: 'sine', dur: 0.2, gain: 0.09 });
    },
    eat: () => {
      burst({ dur: 0.09, frequency: 1600, q: 2, gain: 0.08 });
      burst({ dur: 0.09, frequency: 1200, q: 2, gain: 0.06 });
    },
    swing: () => {
      burst({ dur: 0.14, frequency: 2400, q: 0.7, gain: 0.06, type: 'highpass' });
    },
    hit: () => {
      burst({ dur: 0.12, frequency: 780, q: 1.4, gain: 0.17 });
      tone({ freq: 300, to: 150, type: 'square', dur: 0.09, gain: 0.04 });
    },
    hurt: () => {
      tone({ freq: 220, to: 90, type: 'sawtooth', dur: 0.32, gain: 0.1 });
      burst({ dur: 0.2, frequency: 320, q: 0.8, gain: 0.12 });
    },
    monster: () => {
      tone({ freq: 96, to: 62, type: 'sawtooth', dur: 0.9, gain: 0.055 });
      tone({ freq: 143, to: 88, type: 'sine', dur: 0.8, gain: 0.04, delay: 0.06 });
    },
    dawn: () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        tone({ freq, type: 'sine', dur: 1.6, gain: 0.055, delay: index * 0.16 });
      });
    },
    win: () => {
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        tone({ freq, type: 'triangle', dur: 2.2, gain: 0.06, delay: index * 0.2 });
      });
    },
    deny: () => {
      tone({ freq: 180, to: 140, type: 'square', dur: 0.12, gain: 0.045 });
    },
    lit: () => {
      burst({ dur: 0.4, frequency: 600, q: 0.7, gain: 0.14 });
      tone({ freq: 320, to: 640, type: 'sine', dur: 0.5, gain: 0.06 });
    },
  };

  return {
    start,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    /** 夜间环境：风起来，水面安静下去，低频垫音浮上来。 */
    blend(night, fireNear, dt) {
      if (!ctx) return;
      const t = ctx.currentTime;
      if (windGain) windGain.gain.setTargetAtTime(0.02 + night * 0.05, t, 0.6);
      if (oceanGain) oceanGain.gain.setTargetAtTime(0.08 - night * 0.03, t, 0.6);
      if (padGain) padGain.gain.setTargetAtTime(night * 0.05, t, 0.8);
      fireTimer -= dt;
      if (fireNear && fireTimer <= 0) {
        fireTimer = 0.08 + Math.random() * 0.3;
        burst({ dur: 0.04, frequency: 900 + Math.random() * 900, q: 2.4, gain: 0.05 });
      }
    },
    play(name) {
      if (!ctx || muted) return;
      effects[name]?.();
    },
  };
}
