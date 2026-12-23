// What each moment sounds like, and how a crowd of them stays readable.
import type { Cue } from "./sim";

export type Sound = Cue | "tap" | "hint" | "lost" | "over";

/** A tone sliding from one pitch to another, `after` seconds into its sound. */
type Note = {
  from: number;
  to: number;
  len: number;
  amp: number;
  after?: number;
  wobble?: number;
};
/** A recording: how loud to play it, and how much silence it starts with. */
type Clip = { url: string; amp: number; skip: number; rate?: number };

const SYNTHS: Partial<Record<Sound, Note[]>> = {
  meal: [{ from: 500, to: 800, len: 0.07, amp: 0.24 }],
  poison: [{ from: 380, to: 150, len: 0.25, amp: 0.36, wobble: 18 }],
  split: [
    { from: 520, to: 520, len: 0.12, amp: 0.36 },
    { from: 660, to: 660, len: 0.16, amp: 0.36, after: 0.07 },
  ],
  death: [{ from: 320, to: 160, len: 0.5, amp: 0.25 }],
  hint: [
    { from: 660, to: 660, len: 0.5, amp: 0.15 },
    { from: 878, to: 878, len: 0.5, amp: 0.15 },
  ],
  over: [1, 1.19, 1.5].map((up) => ({ from: 220 * up, to: 55 * up, len: 3, amp: 0.12 })),
};

// All CC0 (public domain), by rubberduck on opengameart.org.
const CLIPS: Partial<Record<Sound, Clip>> = {
  evolved: {
    url: new URL("./sounds/evolved.m4a", import.meta.url).href,
    amp: 1.14,
    skip: 0.02,
    rate: 1.2,
  },
  eaten: {
    url: new URL("./sounds/eaten.m4a", import.meta.url).href,
    amp: 1.56,
    skip: 0.01,
    rate: 0.8,
  },
  arrives: {
    url: new URL("./sounds/arrives.m4a", import.meta.url).href,
    amp: 1,
    skip: 0.07,
    rate: 0.7,
  },
  tap: { url: new URL("./sounds/tap.m4a", import.meta.url).href, amp: 1.23, skip: 0.01 },
  lost: {
    url: new URL("./sounds/lost.m4a", import.meta.url).href,
    amp: 0.58,
    skip: 0.1,
    rate: 0.8,
  },
};

/** The closest two of one sound may start, in seconds. */
const GAP: Partial<Record<Sound, number>> = {
  meal: 0.12,
  poison: 0.14,
  split: 0.15,
  death: 0.18,
  eaten: 0.25,
};
/** Seconds of memory for how busy a sound has been. */
const HEAT = 3;

/**
 * No count per minute. Whatever lands within a sound's gap becomes one, a little louder
 * the more it holds, and a sound that keeps coming gets quieter each time.
 */
export function bunch(play: (sound: Sound, loud: number) => void) {
  const state = new Map<Sound, { waiting: number; heat: number; last: number }>();
  let before = 0;
  return {
    add(sound: Sound) {
      let s = state.get(sound);
      if (!s) state.set(sound, (s = { waiting: 0, heat: 0, last: -Infinity }));
      s.waiting++;
      s.heat++;
    },
    flush(now: number) {
      const fade = Math.exp((before - now) / HEAT);
      before = now;
      for (const [sound, s] of state) {
        s.heat *= fade;
        if (!s.waiting || now - s.last < (GAP[sound] ?? 0.25)) continue;
        const louder = 1 + 0.35 * Math.log2(s.waiting);
        play(sound, louder / Math.sqrt(1 + s.heat / HEAT / 4));
        s.waiting = 0;
        s.last = now;
      }
    },
  };
}

/**
 * Silent until `wake` is called from a tap or key press, as browsers require.
 * Nothing from before then is saved up.
 */
export function speakers() {
  let ctx: AudioContext | undefined;
  let out: AudioNode;
  const buffers = new Map<Sound, AudioBuffer>();

  function play(sound: Sound, loud: number) {
    const audio = ctx!;
    const at = audio.currentTime;
    // Never quite the same twice, so a crowd doesn't turn into one buzzing note.
    const vary = GAP[sound] ? 0.94 + Math.random() * 0.12 : 1;
    const clip = CLIPS[sound];
    const buffer = buffers.get(sound);
    if (clip && buffer) {
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      source.buffer = buffer;
      source.playbackRate.value = (clip.rate ?? 1) * vary;
      gain.gain.value = clip.amp * loud;
      source.connect(gain).connect(out);
      source.start(at, clip.skip);
    }
    for (const { from, to, len, amp, after = 0, wobble } of SYNTHS[sound] ?? []) {
      const start = at + after;
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.frequency.setValueAtTime(from * vary, start);
      tone.frequency.exponentialRampToValueAtTime(to * vary, start + len);
      gain.gain.setValueAtTime(0, at);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(amp * loud, start + Math.min(0.4, len * 0.08));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + len);
      if (wobble) {
        const shake = audio.createOscillator();
        const depth = audio.createGain();
        shake.frequency.value = wobble;
        depth.gain.value = from * 0.04;
        shake.connect(depth).connect(tone.frequency);
        shake.start(start);
        shake.stop(start + len);
      }
      tone.connect(gain).connect(out);
      tone.start(start);
      tone.stop(start + len);
    }
  }

  const queue = bunch(play);
  const awake = () => ctx?.state === "running";
  return {
    wake() {
      if (!ctx) {
        ctx = new AudioContext();
        out = ctx.createDynamicsCompressor();
        out.connect(ctx.destination);
        for (const [sound, { url }] of Object.entries(CLIPS))
          void fetch(url)
            .then((response) => response.arrayBuffer())
            .then((bytes) => ctx!.decodeAudioData(bytes))
            .then((buffer) => buffers.set(sound as Sound, buffer));
      }
      if (ctx.state !== "running") void ctx.resume();
    },
    add(sound: Sound) {
      if (awake()) queue.add(sound);
    },
    /** Call once a frame. */
    flush() {
      if (awake()) queue.flush(ctx!.currentTime);
    },
  };
}
