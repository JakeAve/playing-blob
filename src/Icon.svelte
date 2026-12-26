<script lang="ts">
  // Solid shapes and lines on a 24 unit grid. The button around it carries the name.
  const ICONS = {
    pause: { solid: "M7.5 5h1.5a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5H7.5A1.5 1.5 0 0 1 6 17.5v-11A1.5 1.5 0 0 1 7.5 5Zm7.5 0h1.5A1.5 1.5 0 0 1 18 6.5v11a1.5 1.5 0 0 1-1.5 1.5H15a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 15 5Z" },
    play: { solid: "M8 5.2v13.6a.9.9 0 0 0 1.4.7l10-6.8a.9.9 0 0 0 0-1.4l-10-6.8A.9.9 0 0 0 8 5.2Z" },
    fast: { solid: "M3 6.2v11.6a.8.8 0 0 0 1.3.6L12 12.6v5.2a.8.8 0 0 0 1.3.6l7.4-5.8a.8.8 0 0 0 0-1.2l-7.4-5.8a.8.8 0 0 0-1.3.6v5.2L4.3 5.6A.8.8 0 0 0 3 6.2Z" },
    sound: { solid: "M4 9.5v5h3.2L12 18.6V5.4L7.2 9.5Z", line: "M15.6 9a4.2 4.2 0 0 1 0 6M18.4 6.4a8 8 0 0 1 0 11.2" },
    mute: { solid: "M4 9.5v5h3.2L12 18.6V5.4L7.2 9.5Z", line: "M16.2 9.4l5.2 5.2M21.4 9.4l-5.2 5.2" },
    send: { line: "M12 15V4M7.5 8.5 12 4l4.5 4.5M5 13v6h14v-6" },
    music: {
      line: "M9 17.5V6l10-2v11.5M4.2 17.5a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0M14.2 15.5a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0",
    },
    history: { line: "M4 4v16h16M8 15l3.6-4.4 3 2.4L20 7" },
    restart: { line: "M5 12a7.2 7.2 0 1 0 2.3-5.3L5 8.8M5 4.4v4.4h4.4" },
    help: { line: "M8.6 9a3.5 3.5 0 1 1 5.2 3.1c-1.2.7-1.8 1.4-1.8 2.7M12 18.9v.01" },
    more: { line: "M9.5 6l6 6-6 6" },
    close: { line: "M6 6L18 18M18 6L6 18" },
  } satisfies Record<string, { solid?: string; line?: string }>;

  let { name }: { name: keyof typeof ICONS } = $props();
  const icon: { solid?: string; line?: string } = $derived(ICONS[name]);
</script>

<svg viewBox="0 0 24 24" aria-hidden="true">
  {#if icon.solid}<path d={icon.solid} fill="currentColor" />{/if}
  {#if icon.line}<path class="line" d={icon.line} />{/if}
</svg>

<style>
  svg {
    display: block;
    flex: none;
    inline-size: var(--size-icon);
    block-size: var(--size-icon);
  }
  .line {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
