// The music: made live, never the same twice, and following what happens in the ocean.
// It only reads the world, and has its own AudioContext apart from the sound effects.
import type { World } from "./sim";

export type Layer = "pad" | "bass" | "drums" | "arp" | "bells" | "bubbles";
const LAYERS: Layer[] = ["pad", "bass", "drums", "arp", "bells", "bubbles"];

/** What the music can tell about the game. */
export type Scene = { population: number; species: number; predators: number; famine: boolean };

export const sceneOf = ({ blobs, species, predators, time, famineUntil }: World): Scene => ({
  population: blobs.length,
  species: species.size,
  predators: predators.length,
  famine: time < famineUntil,
});

/** Layers come and go on these boundaries, so a count hovering at a limit can't flap. */
const PHRASE = 4;

/**
 * Call once a bar. A bigger colony gets more layers on top of the pad, and which ones
 * slowly changes. Famine is heard right away. A predator arriving turns it tense for one
 * phrase only: one is in the water most of the time.
 */
export function conductor(random: () => number) {
  const order: Layer[] = ["bass", "bubbles", "arp", "drums", "bells"];
  let calm: Layer[] = [];
  let bars = 0;
  let species = 0;
  let fresh = 0;
  let predators = 0;
  let alarm = 0;
  return (scene: Scene) => {
    if (bars % PHRASE === 0) {
      const { population } = scene;
      const room = population < 8 ? 1 : population < 25 ? 2 : population < 50 ? 3 : 4;
      // Every other phrase, one of those playing steps to the back of the line.
      if (bars && bars % (PHRASE * 2) === 0)
        order.push(...order.splice(Math.floor(random() * room), 1));
      calm = order.slice(0, room);
    }
    bars++;
    // A new species rings the bells for a phrase.
    if (species && scene.species > species) fresh = PHRASE;
    species = scene.species;
    if (scene.predators > predators) alarm = PHRASE;
    predators = scene.predators;
    const tense = alarm > 0;

    const layers = new Set<Layer>(["pad", ...calm]);
    if (fresh) {
      fresh--;
      layers.add("bells");
    }
    if (scene.famine) for (const layer of ["drums", "bass", "arp"] as const) layers.delete(layer);
    if (tense) {
      alarm--;
      layers.add("bass").add("drums");
      layers.delete("bells");
      layers.delete("bubbles");
    }
    return { layers, tense };
  };
}

// ---- The controls in the pause menu ----

/** `level` is 1 to 4, and is kept while the music is off. */
export type MusicSetting = { on: boolean; level: number };

export const volumeOf = ({ on, level }: MusicSetting) => (on ? level : 0);

/** What was saved, or for a new player, music on and quiet. */
export function musicFrom(saved: unknown): MusicSetting {
  const { on, level } = (saved ?? {}) as Partial<MusicSetting>;
  return { on: on !== false, level: level && [1, 2, 3, 4].includes(level) ? level : 2 };
}

/** One step down. Below the first step is off. */
export const quieter = ({ on, level }: MusicSetting): MusicSetting =>
  on && level > 1 ? { on, level: level - 1 } : { on: false, level };

/** One step up. From off, it starts at the first step. */
export const louder = ({ on, level }: MusicSetting): MusicSetting => ({
  on: true,
  level: on ? Math.min(4, level + 1) : 1,
});

// ---- The sound ----

const BPM = 68;
const BEAT = 60 / BPM;
const SIXTEENTH = BEAT / 4;
/** Am9, Fmaj7, Cmaj7, Em7 as MIDI notes, one a bar. */
const CHORDS = [
  [57, 60, 64, 71],
  [53, 57, 60, 64],
  [48, 55, 59, 64],
  [52, 55, 59, 62],
];
/** A minor pentatonic, the key the sound effects already sit near. */
const PENTA = [69, 72, 74, 76, 79, 81, 84];
/** Loudness for each step of the volume control. The first is off. */
const VOLUMES = [0, 0.15, 0.35, 0.65, 1];

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** Melodies of lengths that don't divide each other, so layers rarely line up the same way. */
function melodies() {
  const some = (length: number, chance: number, notes: number) =>
    Array.from({ length }, () =>
      Math.random() < chance ? Math.floor(Math.random() * notes) : null,
    );
  return {
    arp: some(48, 0.8, 4),
    bells: some(80, 0.09, PENTA.length),
    bubbles: some(112, 0.07, 20),
  };
}

type Tone = {
  at: number;
  len: number;
  note: number;
  amp: number;
  type?: OscillatorType;
  attack?: number;
  cutoff?: number;
  glide?: number;
  detune?: number;
};

function synth(ctx: AudioContext) {
  const master = ctx.createGain();
  const limit = ctx.createDynamicsCompressor();
  master.connect(limit).connect(ctx.destination);

  const echo = ctx.createDelay(2);
  const feedback = ctx.createGain();
  const dull = ctx.createBiquadFilter();
  echo.delayTime.value = BEAT * 0.75;
  feedback.gain.value = 0.42;
  dull.frequency.value = 2000;
  echo.connect(dull).connect(feedback).connect(echo);
  dull.connect(master);

  const bus = {} as Record<Layer, GainNode>;
  for (const layer of LAYERS) {
    bus[layer] = ctx.createGain();
    bus[layer].gain.value = 0;
    bus[layer].connect(master);
  }
  for (const layer of ["arp", "bells", "bubbles"] as const) bus[layer].connect(echo);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function tone(to: AudioNode, t: Tone) {
    const { at, len, note, amp, type = "sine", attack = 0.01, cutoff, glide, detune = 0 } = t;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(hz(note), at);
    if (glide) osc.frequency.exponentialRampToValueAtTime(hz(note + glide), at + len);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(amp, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
    let out: AudioNode = osc.connect(gain);
    if (cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.frequency.value = cutoff;
      out = gain.connect(filter);
    }
    out.connect(to);
    osc.start(at);
    osc.stop(at + len);
  }

  function hat(at: number) {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = noise;
    filter.type = "highpass";
    filter.frequency.value = 7000;
    gain.gain.setValueAtTime(0.07 + Math.random() * 0.04, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    source.connect(filter).connect(gain).connect(bus.drums);
    source.start(at, Math.random() * 0.5, 0.06);
  }

  return {
    master,
    mix(on: Set<Layer>, at: number) {
      for (const layer of LAYERS) bus[layer].gain.setTargetAtTime(on.has(layer) ? 1 : 0, at, 0.6);
    },
    /** The `n`th sixteenth note. */
    step(
      n: number,
      at: number,
      { arp, bells, bubbles }: ReturnType<typeof melodies>,
      tense: boolean,
    ) {
      const s = n % 16;
      const chord = CHORDS[Math.floor(n / 16) % CHORDS.length]!;
      if (s === 0)
        for (const note of chord)
          for (const detune of [-7, 7])
            tone(bus.pad, {
              at,
              len: BEAT * 4.6,
              note,
              amp: 0.028,
              type: "triangle",
              attack: BEAT,
              cutoff: tense ? 450 : 900,
              detune,
            });
      if (tense ? s % 2 === 0 : s === 0 || s === 6 || s === 10) {
        const note = 36 + (chord[0]! % 12) + (s === 10 ? 7 : 0);
        const bass = { at, len: SIXTEENTH * (tense ? 1.6 : 4) };
        tone(bus.bass, { ...bass, note, amp: 0.2, type: "triangle" });
        // An octave up, so small speakers have something to play.
        tone(bus.bass, { ...bass, note: note + 12, amp: 0.08, type: "sawtooth", cutoff: 600 });
      }
      if (s === 0) tone(bus.drums, { at, len: 0.22, note: 45, glide: -24, amp: 0.4 });
      if (s === 4 || s === 12) hat(at);

      const a = arp[n % arp.length] ?? null;
      if (a !== null && Math.random() < 0.3)
        tone(bus.arp, {
          at,
          len: SIXTEENTH * 1.8,
          note: chord[a]! + 12,
          amp: 0.05,
          type: "square",
          cutoff: 2200,
        });
      const b = bells[n % bells.length] ?? null;
      if (b !== null) {
        tone(bus.bells, { at, len: 1.8, note: PENTA[b]!, amp: 0.06 });
        tone(bus.bells, { at, len: 0.5, note: PENTA[b]! + 19, amp: 0.015 });
      }
      const c = bubbles[n % bubbles.length] ?? null;
      if (c !== null) tone(bus.bubbles, { at, len: 0.09, note: 76 + c, glide: 12, amp: 0.05 });
    },
  };
}

/**
 * The volume is 0 (off) to 4. Silent until `wake` is called from a tap or key press, as
 * browsers require. It plays on while the game is paused, and stops in a hidden tab.
 */
export function musicPlayer() {
  const arrange = conductor(Math.random);
  let volume = 0;
  /** Browsers only allow sound after a tap or key press. */
  let allowed = false;
  let scene: Scene = { population: 0, species: 0, predators: 0, famine: false };
  let playing: { ctx: AudioContext; out: ReturnType<typeof synth>; timer: number } | undefined;

  function start() {
    const ctx = new AudioContext();
    const out = synth(ctx);
    let notes = melodies();
    let next = ctx.currentTime + 0.1;
    let n = 0;
    let tense = false;
    const tick = () => {
      // A timer that stalled skips what it missed, so it doesn't all play at once.
      next = Math.max(next, ctx.currentTime);
      // Far enough ahead to ride out a busy page.
      for (; next < ctx.currentTime + 1.2; next += SIXTEENTH, n++) {
        if (n % 16 === 0) {
          const bar = arrange(scene);
          tense = bar.tense;
          out.mix(bar.layers, next);
          // New tunes every couple of minutes.
          if (n && n % (16 * 32) === 0) notes = melodies();
        }
        out.step(n, next, notes, tense);
      }
    };
    playing = { ctx, out, timer: window.setInterval(tick, 100) };
    tick();
  }

  function stop() {
    if (!playing) return;
    clearInterval(playing.timer);
    void playing.ctx.close();
    playing = undefined;
  }

  document.addEventListener("visibilitychange", () => {
    void (document.hidden ? playing?.ctx.suspend() : playing?.ctx.resume());
  });

  /** Starts, or picks up where it left off, once the volume and the browser allow. */
  function play() {
    if (!volume || !allowed) return;
    if (!playing) start();
    playing!.out.master.gain.value = VOLUMES[volume]!;
    if (playing!.ctx.state !== "running") void playing!.ctx.resume();
  }

  return {
    setVolume(step: number) {
      volume = VOLUMES[step] === undefined ? 0 : step;
      if (volume) play();
      else stop();
    },
    wake() {
      allowed = true;
      play();
    },
    follow(world: World) {
      scene = sceneOf(world);
    },
  };
}
