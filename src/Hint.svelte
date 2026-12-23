<script lang="ts">
  let { hint, onread }: { hint: string | undefined; onread: () => void } = $props();
</script>

<div class={["hint", { showing: hint }]}>
  <p>{hint}</p>
  {#if hint}
    <button type="button" class="button" onclick={onread}>Got it</button>
  {/if}
</div>

<style>
  .hint {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }
  .showing {
    margin-block-end: var(--space-3);
  }
  p {
    flex: 1;
  }
  button {
    flex: none;
  }
</style>
