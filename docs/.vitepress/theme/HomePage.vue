<script setup lang="ts">
// The site's front page. index.md holds the same words for people reading on GitHub, so change both together.
import { withBase } from "vitepress";
import bots from "../../screenshots/bots--desktop.png";
import board from "../../screenshots/board-pipeline--desktop.png";
import company from "../../screenshots/company-brief--desktop.png";
import people from "../../screenshots/people--desktop.png";

const DEMO = "https://deckhand-ai.vercel.app";

const facts = [
  ["What you need", "An AI key, a free GitHub account, a free Vercel account and your resume. No coding.", "/before-you-start#which-one-should-i-pick", "Help me pick a key"],
  ["What it costs", "Hosting can run on free plans. AI is free to start with Google Gemini, or from $5 with Claude or OpenAI."],
  ["How long it takes", "Putting it online takes about 5 minutes. Then a setup window walks you through the rest."],
];

const outcomes = [
  ["Know which jobs are worth your time", "Each new job is scored against your titles, pay and location, with the reasons."],
  ["Stop rereading the same listings", "New openings land in one Inbox. Jobs you already have or passed on are skipped."],
  ["Apply with something written for that job", "Get a cover letter and a tailored resume built from your real work history, as Word files you check first."],
  ["Know what to do next", "Today shows offers to answer, interviews to prepare for and applications that have gone quiet."],
];

const shown = [
  {
    title: "Know the company before you apply",
    text: "See what it does, its size, recent news and open roles. Every fact links to its source.",
    image: company,
    alt: "Company tab with a short brief, funding stage, size, recent news and open roles, each with a source link",
  },
  {
    title: "Reach a person, not just a form",
    text: "Find recruiters and likely hiring managers, then start from a drafted message. You send it yourself, and Deckhand remembers who you've written to.",
    image: people,
    alt: "People tab with two saved contacts at a company and a button to find more people",
  },
];

const compared = [
  ["Look for openings", "You get a list, and sort out the ones you've already seen.", "Only new ones reach your Inbox."],
  ["Wonder if a job fits", "You paste in each posting, one at a time.", "Each new one is scored against your titles, pay and location."],
  ["Look up a company", "You check which parts have a source.", "Facts come with a source, or say Not found."],
  ["Want to reach someone", "You get names, then keep your own list.", "Names come with a source, and your contacts stay with the company."],
  ["Come back a week later", "You dig through old chats.", "Your board shows where every application stands."],
];

const botPoints = [
  ["Ask once, and let it look", "Your bot can read your target titles, pay and location, then add the openings it finds to your Inbox."],
  ["No repeats, even with several bots", "Deckhand turns away jobs you already have, and gives each waiting task to one bot at a time."],
  ["You make the calls", "You choose what each bot can do and can cut it off at any time. Changes are recorded under its name. Bots can't delete jobs or see your resume, contact details or AI key."],
];

const stages = [
  { title: "Get ready", text: "Pick an AI key and a password.", first: 1, steps: [["Before you start", "/before-you-start"]] },
  { title: "Put it online", text: "Press one button and wait for it to build.", first: 2, steps: [["Deploy", "/guide/deploy"], ["Sign in", "/guide/sign-in"]] },
  { title: "Tell it about you", text: "Your resume fills in most of it.", first: 4, steps: [["Add an AI key", "/guide/ai-key"], ["Add your resume", "/guide/resume"], ["Set job preferences", "/guide/preferences"]] },
  { title: "Start your search", text: "Find jobs, sort them, apply.", first: 7, steps: [["Find your first jobs", "/guide/first-jobs"], ["Sort the Inbox", "/guide/inbox"], ["Tailor a resume", "/guide/tailor"]] },
];
</script>

<template>
  <div class="home">
    <section class="band split">
      <div class="stack">
        <h1>Spend your time on the jobs worth applying to</h1>
        <p class="lead">Deckhand finds openings, tells you which ones fit and why, and helps you apply with a tailored resume, a letter and someone to write to. You run it in your own accounts.</p>
        <p class="buttons">
          <a class="button" :href="withBase('/before-you-start')">Start the setup guide</a>
          <a class="button quiet" :href="DEMO">Try the demo first</a>
        </p>
        <p class="small">The demo has sample data and needs no sign-up.</p>
      </div>
      <img :src="board" width="2560" height="1600" alt="Deckhand board with jobs sorted into Prospects, Applied, Screening, Interview and Offer">
    </section>

    <section class="band tint" aria-label="Before you start">
      <div class="thirds">
        <div v-for="[title, text, link, label] in facts" :key="title"><h2 class="minor">{{ title }}</h2><p>{{ text }} <a v-if="link" :href="withBase(link)">{{ label }}</a></p></div>
      </div>
    </section>

    <section class="band">
      <h2>What you get out of it</h2>
      <div class="quarters">
        <div v-for="[title, text] in outcomes" :key="title"><h3>{{ title }}</h3><p>{{ text }}</p></div>
      </div>
      <div v-for="item in shown" :key="item.title" class="split shown">
        <div class="stack"><h3 class="major">{{ item.title }}</h3><p>{{ item.text }}</p></div>
        <img :src="item.image" width="2560" height="1600" loading="lazy" :alt="item.alt">
      </div>
      <p class="small">The people and companies in these pictures are made up.</p>
    </section>

    <section class="band tint">
      <h2>Why not just ask ChatGPT or Claude?</h2>
      <p class="intro">You can, and for a few applications that may be enough. Deckhand helps when a search runs for weeks.</p>
      <table>
        <thead><tr><th scope="col">When you</th><th scope="col">In a chat</th><th scope="col">In Deckhand</th></tr></thead>
        <tbody>
          <tr v-for="[when, chat, deckhand] in compared" :key="when">
            <th scope="row">{{ when }}</th>
            <td><span class="label">In a chat</span>{{ chat }}</td>
            <td class="ours"><span class="label">In Deckhand</span>{{ deckhand }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="band">
      <h2>Already use a bot? Put it to work</h2>
      <p class="intro">Connect Claude or another bot, and everything it finds lands in the same place as the rest of your search. Connect several and they share one board.</p>
      <div class="split">
        <ul class="points">
          <li v-for="[title, text] in botPoints" :key="title"><h3>{{ title }}</h3><p>{{ text }}</p></li>
        </ul>
        <div class="stack">
          <img :src="bots" width="2560" height="1600" loading="lazy" alt="Bots page with two connected bots, showing how many jobs each one added and how many repeats were turned away">
          <p class="links"><a :href="withBase('/claude-quickstart')">Connect Claude</a><a :href="withBase('/reference/bots')">Connect another bot</a></p>
        </div>
      </div>
    </section>

    <section class="band tint">
      <h2>Set it up in nine steps</h2>
      <div class="quarters">
        <div v-for="stage in stages" :key="stage.title" class="stage">
          <h3>{{ stage.title }}</h3>
          <p>{{ stage.text }}</p>
          <ol :start="stage.first"><li v-for="[name, link] in stage.steps" :key="link"><a :href="withBase(link)">{{ name }}</a></li></ol>
        </div>
      </div>
      <p class="buttons"><a class="button" :href="withBase('/before-you-start')">Start the setup guide</a></p>
    </section>
  </div>
</template>

<style>
.home { color: var(--vp-c-text-1); font-size: 16px; line-height: 1.55; }
.home h1, .home h2, .home h3, .home p, .home ol { margin: 0; }
.home h1 { font-size: clamp(34px, 4vw, 46px); line-height: 1.12; letter-spacing: -0.02em; font-weight: 700; text-wrap: balance; }
.home h2 { font-size: 28px; line-height: 1.25; letter-spacing: -0.01em; font-weight: 600; }
.home h3, .home h2.minor { font-size: 18px; line-height: 1.35; letter-spacing: 0; font-weight: 600; }
.home h3.major { font-size: 24px; }
.home p { color: var(--vp-c-text-2); }
.home .lead { font-size: 19px; }
.home .small { font-size: 14px; }
.home .intro { max-width: 680px; }
.home img { width: 100%; height: auto; border: 1px solid var(--vp-c-divider); border-radius: 12px; }
.home a:not(.button) { color: var(--vp-c-brand-1); font-weight: 500; text-decoration: underline; text-underline-offset: 3px; }

.home .band { display: flex; flex-direction: column; gap: 28px; padding: 56px max(24px, calc((100% - 1152px) / 2)); }
.home .tint { background: var(--vp-c-bg-alt); border-block: 1px solid var(--vp-c-divider); }
.home .stack { display: flex; flex-direction: column; gap: 20px; }
.home .split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 48px; align-items: center; }
.home .shown:nth-of-type(odd) > .stack { order: 2; }
.home .thirds { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; }
.home .quarters { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 32px; }
.home .thirds > div, .home .quarters > div { display: flex; flex-direction: column; gap: 8px; }

.home .points { display: flex; flex-direction: column; gap: 24px; margin: 0; padding: 0; list-style: none; }
.home .points li { display: flex; flex-direction: column; gap: 8px; }
.home .links { display: flex; flex-wrap: wrap; gap: 8px 24px; }

.home .buttons { display: flex; flex-wrap: wrap; gap: 12px; }
.home .button { display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; border: 1px solid var(--vp-c-brand-3); border-radius: 8px; background: var(--vp-c-brand-3); color: #fff; font-weight: 600; }
.home .button:hover { background: var(--vp-c-brand-2); }
.dark .home .button:hover { background: var(--vp-c-brand-3); }
.home .button.quiet, .dark .home .button.quiet { border-color: var(--vp-c-text-3); background: transparent; color: var(--vp-c-text-1); }

.home table { width: 100%; border-collapse: collapse; text-align: left; }
.home th, .home td { padding: 16px 24px 16px 0; border-bottom: 1px solid var(--vp-c-divider); vertical-align: top; }
.home th { font-weight: 600; }
.home td { width: 38%; color: var(--vp-c-text-2); }
.home td.ours { color: var(--vp-c-text-1); font-weight: 500; }
.home .label { display: none; }

.home .stage { border-top: 3px solid var(--vp-c-brand-1); padding-top: 16px; }
.home .stage ol { display: flex; flex-direction: column; gap: 8px; padding-left: 20px; list-style: decimal; }

@media (max-width: 900px) {
  .home .quarters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 680px) {
  .home .split, .home .thirds, .home .quarters { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .home .shown > .stack, .home .shown:nth-of-type(odd) > .stack { order: 0; }
  .home thead { display: none; }
  .home tr { display: block; padding: 16px 0; border-bottom: 1px solid var(--vp-c-divider); }
  .home th, .home td { display: block; width: auto; padding: 4px 0; border: 0; }
  .home .label { display: block; font-size: 14px; font-weight: 600; color: var(--vp-c-text-2); }
}
</style>
