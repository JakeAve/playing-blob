<script lang="ts">
  import { untrack } from "svelte";
  import { drawOcean } from "./draw";
  import Icon from "./Icon.svelte";
  import { living, type World } from "./sim";
  import { toLink } from "./snapshot";
  import { clock, NOTES, tally } from "./words";

  // The ocean is held still while this is open, so nothing here has to keep up with it.
  let { world, onclose }: { world: World; onclose: () => void } = $props();

  /** The long side of the picture, in pixels. */
  const LONG = 1600;
  const canSend = "share" in navigator;

  const size = $derived(tally(world.blobs.length, living(world).length));
  const time = $derived(clock(world.time));

  // Both are made ahead of time, because a browser only shares straight after a tap.
  // Undefined until ready, null if it can't be made.
  let link = $state<string | null>();
  let picture = $state.raw<File | null>();
  let note = $state<number | null>(0);
  let message = $state("");

  let latest = 0;
  async function choose(next: number | null) {
    const turn = ++latest;
    note = next;
    link = undefined;
    message = "";
    const made = await toLink(world, next).then(
      (value) => `${location.origin}${location.pathname}#m=${value}`,
      () => null,
    );
    // Another note may have been picked meanwhile.
    if (turn === latest) link = made;
  }

  function open(dialog: HTMLDialogElement) {
    dialog.showModal();
    untrack(() => void choose(note));
  }

  function draw(canvas: HTMLCanvasElement) {
    untrack(() => {
      const short = Math.round((LONG * world.height) / world.width);
      const upright = innerHeight > innerWidth;
      canvas.width = upright ? short : LONG;
      canvas.height = upright ? LONG : short;
      drawOcean(canvas, world, null);
    });
    canvas.toBlob((blob) => {
      picture = blob && new File([blob], "playing-blob.png", { type: blob.type });
    });
  }

  async function send() {
    if (!link) return;
    message = "";
    const said = note === null ? "" : `${NOTES[note]} `;
    const data: ShareData = { url: link, text: `${said}${size} at ${time}` };
    const withPicture = { ...data, files: picture ? [picture] : [] };
    try {
      await navigator.share(picture && navigator.canShare?.(withPicture) ? withPicture : data);
    } catch (error) {
      // They closed the share menu.
      if (error instanceof DOMException && error.name === "AbortError") return;
      message = "That didn't send. Try copying the link.";
    }
  }

  async function copy() {
    if (!link) return;
    try {
      // Missing on plain http.
      if (!navigator.clipboard) throw new Error("No clipboard");
      await navigator.clipboard.writeText(link);
      message = "Link copied";
    } catch {
      message = "The link didn't copy.";
    }
  }

  function savePicture() {
    if (!picture) return;
    const url = URL.createObjectURL(picture);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = picture.name;
    anchor.click();
    // Phones may ask first, and the picture has to last until they answer.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
</script>

<dialog {@attach open} {onclose} aria-labelledby="share">
  <header>
    <h2 id="share">Share this moment</h2>
    <form method="dialog">
      <button class="button close" aria-label="Close" title="Close"><Icon name="close" /></button>
    </form>
  </header>

  <div class="card">
    <canvas {@attach draw}>The ocean at this moment</canvas>
    <p><strong>{size}</strong><span class="muted">at {time}</span></p>
  </div>

  <div class="notes" role="group" aria-label="Note">
    {#each [...NOTES.keys(), null] as choice (choice)}
      <button type="button" class="button" aria-pressed={note === choice} onclick={() => choose(choice)}>
        {choice === null ? "No note" : NOTES[choice]}
      </button>
    {/each}
  </div>

  {#if canSend}
    <button type="button" class="button accent main" disabled={!link || picture === undefined} onclick={send}>
      <Icon name="send" />Send
    </button>
  {/if}
  <div class="others">
    <button type="button" class="button main" disabled={!link} onclick={copy}>Copy link</button>
    <button type="button" class="button main" disabled={!picture} onclick={savePicture}>Save picture</button>
  </div>
  <p class="message" role="status">
    {link === null ? "This ocean is too big for a link, but you can save the picture." : message}
  </p>
</dialog>

<style>
  /* It rises from the bottom, like the panel. */
  dialog {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    box-sizing: border-box;
    inline-size: min(100%, var(--size-panel-low));
    max-inline-size: none;
    max-block-size: calc(100dvh - var(--edge-top) - var(--space-3));
    margin-block-end: 0;
    padding: var(--space-3) var(--edge-side) var(--edge-bottom);
    overflow-y: auto;
    border: var(--border-width) solid var(--color-border);
    border-block-end: 0;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    background: var(--color-bg);
    color: var(--color-text);
  }
  dialog::backdrop {
    background: var(--color-veil);
  }
  /* Scroll when it's short on room, rather than squash. */
  dialog > * {
    flex: none;
  }
  header,
  .card > p {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .close,
  .main {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    border-radius: var(--radius-full);
  }
  .close {
    padding: 0;
  }
  .main {
    min-block-size: var(--size-chip);
    font-weight: var(--weight-bold);
  }
  .card {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-2);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
  }
  .card > p {
    padding: 0 var(--space-2);
  }
  canvas {
    display: block;
    inline-size: 100%;
    block-size: var(--size-chart);
    border-radius: var(--radius-lg);
    object-fit: cover;
  }
  .notes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .notes > button {
    border-radius: var(--radius-full);
    font-size: var(--text-sm);
  }
  .others {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2);
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .message {
    min-block-size: calc(1em * var(--leading-normal));
    text-align: center;
  }
</style>
