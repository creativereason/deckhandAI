<script setup lang="ts">
// Two questions, one key to get. The section around it in before-you-start.md compares every provider,
// and is all that shows on GitHub.
import { computed, ref } from "vue";
import { withBase } from "vitepress";

const pay = ref("free");
const search = ref("yes");

const pick = computed(() => {
  const searching = search.value === "yes";
  if (pay.value === "free") {
    return {
      name: searching ? "Google Gemini, plus a Brave Search key" : "Google Gemini",
      why: "Free to start. On the free tier, Google uses what you send to improve its products, and your resume is part of that.",
      note: searching ? "Gemini can't search for jobs by itself in Deckhand, so you add a Brave key too." : "",
      links: [["Get a Gemini key", "/keys/gemini"], ...(searching ? [["Get a Brave key", "/keys/brave"]] : [])],
    };
  }
  return {
    name: "Anthropic (Claude)",
    why: searching ? "One key does everything, job searches included." : "One key does everything, and it can search for jobs if you change your mind.",
    note: "You buy at least $5 of credit first. Already use OpenAI or Grok? Those work too.",
    links: [["Get an Anthropic key", "/keys/anthropic"]],
  };
});
</script>

<template>
  <div class="picker">
    <fieldset>
      <legend>Do you want to pay to start?</legend>
      <label><input v-model="pay" type="radio" name="pay" value="free">No, start free</label>
      <label><input v-model="pay" type="radio" name="pay" value="paid">Yes, from $5 is fine</label>
    </fieldset>
    <fieldset>
      <legend>Should Deckhand search for jobs for you?</legend>
      <label><input v-model="search" type="radio" name="search" value="yes">Yes</label>
      <label><input v-model="search" type="radio" name="search" value="no">No, I'll add jobs or use my own bot</label>
    </fieldset>
    <div class="answer" aria-live="polite">
      <p><strong>{{ pick.name }}</strong></p>
      <p>{{ pick.why }}</p>
      <p v-if="pick.note">{{ pick.note }}</p>
      <p class="links"><a v-for="[text, link] in pick.links" :key="link" :href="withBase(link)">{{ text }}</a></p>
    </div>
  </div>
</template>

<style scoped>
.picker { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 24px; margin: 24px 0; }
fieldset { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; border: 0; }
legend { padding: 0 0 8px; font-weight: 600; }
label { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 8px 16px; border: 1px solid var(--vp-c-text-3); border-radius: 8px; cursor: pointer; }
label:has(:checked) { border-color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); }
label:has(:focus-visible) { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
input { flex: none; width: 20px; height: 20px; accent-color: var(--vp-c-brand-3); }
.answer { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 8px; padding: 20px; border: 2px solid var(--vp-c-brand-1); border-radius: 12px; }
.answer p { margin: 0; }
.answer strong { font-size: 20px; }
.links { display: flex; flex-wrap: wrap; gap: 8px 24px; }
</style>
