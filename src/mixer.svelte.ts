// Which sounds are on: effects and music, the player's choices, and what was silenced.
import { musicPlayer, volumeOf, type MusicSetting } from "./music";
import { forget, load, save } from "./save";
import { speakers, type Sound } from "./sound";
import type { World } from "./sim";

const EFFECTS_OFF = "playing-blob-sound-off";
const MUSIC = "playing-blob-music";
/** What the top bar's button silenced, so it can bring it back. */
const HUSHED = "playing-blob-hushed";

function savedMusic(): MusicSetting {
  const { on, level } = (load(MUSIC) ?? {}) as Partial<MusicSetting>;
  return { on: on === true, level: level && [1, 2, 3, 4].includes(level) ? level : 3 };
}

export function mixer() {
  const sounds = speakers();
  const player = musicPlayer();
  const saved = savedMusic();
  let effects = $state(load(EFFECTS_OFF) !== true);
  let music = $state.raw(saved);
  player.setVolume(volumeOf(saved));

  function setEffects(on: boolean) {
    effects = on;
    save(EFFECTS_OFF, !on);
    wake();
  }

  function setMusic(next: MusicSetting) {
    music = next;
    save(MUSIC, next);
    player.setVolume(volumeOf(next));
  }

  /** Browsers only allow sound once the player has tapped or pressed a key. */
  function wake() {
    if (effects) sounds.wake();
    player.wake();
  }

  return {
    get effects() {
      return effects;
    },
    get music() {
      return music;
    },
    get audible() {
      return effects || music.on;
    },
    wake,
    hear(sound: Sound) {
      if (effects) sounds.add(sound);
    },
    /** Call once a frame. */
    flush: () => sounds.flush(),
    /** Fits the music to what is going on in the ocean. */
    follow: (world: World) => player.follow(world),

    // What was silenced is only good until something else changes the sound.
    toggleEffects() {
      forget(HUSHED);
      setEffects(!effects);
    },
    changeMusic(next: MusicSetting) {
      forget(HUSHED);
      setMusic(next);
    },
    /** Effects and music together: silences both, then brings back whichever were on. */
    toggleAll() {
      if (effects || music.on) {
        save(HUSHED, { effects, music: music.on });
        setEffects(false);
        setMusic({ ...music, on: false });
        return;
      }
      const had = (load(HUSHED) ?? { effects: true, music: false }) as {
        effects: boolean;
        music: boolean;
      };
      forget(HUSHED);
      setEffects(had.effects);
      setMusic({ ...music, on: had.music });
    },
  };
}
