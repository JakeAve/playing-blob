<script lang="ts">
  import Icon from "./Icon.svelte";
  import { louder, quieter, volumeOf, type MusicSetting } from "./music";

  let {
    population,
    sound,
    onsound,
    music,
    onmusic,
    onplay,
    onhelp,
    onshare,
    onhistory,
    onrestart,
    own,
    onown,
    onclose,
  }: {
    population: number;
    sound: boolean;
    onsound: () => void;
    music: MusicSetting;
    onmusic: (next: MusicSetting) => void;
    onplay: () => void;
    onhelp: () => void;
    onshare: () => void;
    onhistory: () => void;
    onrestart: () => void;
    /** In a friend's ocean, what to call going to the player's own. It replaces Restart. */
    own: string | undefined;
    onown: () => void;
    /** The menu goes, but the game stays paused. */
    onclose: () => void;
  } = $props();

  let sure = $state(false);
  const number = new Intl.NumberFormat("en");

  const open = (dialog: HTMLDialogElement) => dialog.showModal();
  const focus = (button: HTMLButtonElement) => button.focus();

  function tap(event: MouseEvent & { currentTarget: HTMLDialogElement }) {
    // The dialog is all padding-free, so only a tap on the water around it lands on the dialog itself.
    if (event.target === event.currentTarget) event.currentTarget.close();
  }
</script>

<dialog {@attach open} {onclose} onclick={tap} aria-labelledby="paused">
  {#if sure}
    <div class="card sure">
      <h2 id="paused">Start over?</h2>
      <p>
        {population === 1 ? "Your last blob and its" : `Your ${number.format(population)} blobs and their`} history will be gone.
      </p>
      <button type="button" class="main" {@attach focus} onclick={() => (sure = false)}>Keep this one</button>
      <button type="button" onclick={onrestart}>Start a new ocean</button>
    </div>
  {:else}
    <div class="card">
      <div class="top">
        <h2 id="paused">Paused</h2>
        <button type="button" class="main" {@attach focus} onclick={onplay}><Icon name="play" />Keep playing</button>
      </div>
      <div class="rows">
        <button type="button" onclick={onhelp}>
          <Icon name="help" /><span>How to play</span><Icon name="more" />
        </button>
        {#if population}
          <button type="button" onclick={onshare}>
            <Icon name="send" /><span>Share this moment</span><Icon name="more" />
          </button>
        {/if}
        <button type="button" role="switch" aria-checked={sound} onclick={onsound}>
          <Icon name={sound ? "sound" : "mute"} /><span>Sound effects</span><span class="switch"></span>
        </button>
        <div class="music">
          <button type="button" role="switch" aria-checked={music.on} onclick={() => onmusic({ ...music, on: !music.on })}>
            <Icon name="music" /><span>Music</span><span class="switch"></span>
          </button>
          <div class="rocker" role="group" aria-label="Music volume">
            <button type="button" aria-label="Quieter" aria-disabled={!music.on} onclick={() => onmusic(quieter(music))}>
              <Icon name="mute" />
            </button>
            <div class="steps" aria-hidden="true">
              {#each [1, 2, 3, 4] as step (step)}<i class={{ lit: volumeOf(music) >= step }}></i>{/each}
            </div>
            <button type="button" aria-label="Louder" onclick={() => onmusic(louder(music))}>
              <Icon name="sound" />
            </button>
          </div>
          <p class="sr-only" role="status">{music.on ? `Music volume ${music.level} of 4` : "Music off"}</p>
        </div>
        <button type="button" onclick={onhistory}>
          <Icon name="history" /><span>History</span><Icon name="more" />
        </button>
        {#if own}
          <button type="button" onclick={onown}><Icon name="restart" /><span>{own}</span></button>
        {:else}
          <button type="button" onclick={() => (sure = true)}><Icon name="restart" /><span>Restart</span></button>
        {/if}
      </div>
    </div>
  {/if}
</dialog>

<style>
  dialog {
    box-sizing: border-box;
    inline-size: min(100% - 2 * var(--edge-side), var(--size-menu));
    max-block-size: calc(100% - 2 * var(--space-2));
    padding: 0;
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-panel);
    color: var(--color-text);
  }
  dialog::backdrop {
    background: var(--color-veil);
  }
  .card {
    display: grid;
    gap: var(--space-4);
    padding: var(--space-4);
  }
  .top {
    display: grid;
    gap: var(--space-4);
  }
  h2,
  p {
    margin: 0;
    text-align: center;
    text-wrap: balance;
  }
  h2 {
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
  }
  p {
    color: var(--color-text-muted);
  }
  .sure {
    gap: var(--space-3);
  }
  button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    inline-size: 100%;
    min-block-size: var(--size-chip);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-full);
    background: var(--color-surface);
    color: inherit;
    font: inherit;
    font-weight: var(--weight-bold);
    cursor: pointer;
    touch-action: manipulation;
  }
  .main {
    border-color: var(--color-accent);
    background: var(--color-accent);
    color: var(--color-bg);
  }
  button:focus-visible {
    outline: var(--focus-width) solid var(--color-text-muted);
    outline-offset: var(--border-width);
  }
  .rows > button,
  .music > button {
    gap: var(--space-3);
    padding: 0 var(--space-1);
    border: 0;
    border-block-start: var(--border-width) solid var(--color-pressed);
    border-radius: 0;
    background: none;
    text-align: start;
  }
  .rows [role="switch"] > span:first-of-type,
  .rows > button > span:first-of-type {
    flex: 1;
  }
  .rows :global(svg) {
    color: var(--color-text-muted);
  }
  .switch {
    box-sizing: border-box;
    inline-size: var(--size-switch);
    padding: calc(var(--space-1) - var(--border-width));
    border: var(--border-width) solid var(--color-text-muted);
    border-radius: var(--radius-full);
    background: var(--color-pressed);
  }
  .switch::after {
    content: "";
    display: block;
    inline-size: var(--size-icon);
    block-size: var(--size-icon);
    border-radius: var(--radius-full);
    background: var(--color-text-muted);
  }
  .music {
    border-block-start: var(--border-width) solid var(--color-pressed);
  }
  .music > button {
    border: 0;
  }
  .rocker {
    display: flex;
    align-items: center;
    margin-block-end: var(--space-2);
    margin-inline-start: var(--space-6);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-full);
    background: var(--color-surface);
  }
  .rocker > button {
    flex: none;
    inline-size: var(--size-chip);
    min-block-size: var(--size-target);
    border: 0;
    background: none;
  }
  .steps {
    display: flex;
    flex: 1;
    gap: var(--space-1);
  }
  .steps > i {
    flex: 1;
    block-size: var(--space-2);
    border-radius: var(--radius-full);
    background: var(--color-pressed);
  }
  .steps > .lit {
    background: var(--color-accent);
  }
  [aria-checked="true"] > .switch {
    border-color: var(--color-accent);
    background: var(--color-accent);
  }
  [aria-checked="true"] > .switch::after {
    margin-inline-start: auto;
    background: var(--color-bg);
  }
  @media (height < 30rem) {
    dialog:has(.rows) {
      inline-size: min(100% - 2 * var(--edge-side), var(--size-menu-wide));
    }
    .card:has(.rows) {
      grid-template-columns: 2fr 3fr;
      gap: var(--space-5);
      align-items: center;
    }
  }
</style>
