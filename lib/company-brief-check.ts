// Decides what of the AI's answer is shown. The AI's word is never enough: each fact must point at a
// source that was read, that names the company, and whose words carry it. Anything else is dropped. Pure.
import { datesIn, keyStems, namesCompany, numbersIn, passagesOf, says, stemsIn } from "@/lib/company-brief-match";
import type { BriefAnswer, BriefClaim, BriefQuestion, BriefSource } from "@/lib/company-brief-text";
import type { BriefAbout, BriefFact, ResearchedText } from "@/lib/company-brief-types";
import { normalizeLink } from "@/lib/contacts";
import { hostHasName, onSite, pageLabel } from "@/lib/web-research";

const MAX_NEWS = 4;
const MAX_SENTENCES = 3;
/** How much of a sentence's own wording must come from its sources. */
const ABOUT_SHARE = 0.7;

/** With a known website, another site carrying the same name is most likely another company. */
const isNamesake = (url: string, { company, site }: BriefQuestion) => site !== null && !onSite(url, site) && hostHasName(url, company);

/** The company's own page, or one whose title names it, is about the company throughout. */
const isAbout = (source: BriefSource, { company, site }: BriefQuestion) =>
  (site !== null && onSite(source.url, site)) || namesCompany(source.title, company);

const usable = (source: BriefSource, question: BriefQuestion) =>
  !isNamesake(source.url, question) && (isAbout(source, question) || namesCompany(source.text, question.company));

function sourceFor(ref: string, sources: BriefSource[], question: BriefQuestion): BriefSource | undefined {
  const source = /^\d+$/.test(ref) ? sources[Number(ref) - 1] : sources.find((other) => normalizeLink(other.url) === normalizeLink(ref));
  return source && usable(source, question) ? source : undefined;
}

/** What a passage must also do for each kind of fact. */
type Test = (passage: string, value: string) => boolean;

const PEOPLE = /\b(?:employees|people|staff|team|headcount|workers|employs|employing)\b/i;
const PUBLIC = /publicly[\s-](?:traded|listed|held)|public(?:ly)? company|went public|goes public|\bnasdaq\b|\bnyse\b|\bipo\b/i;
const CUTS = /lay[\s-]?offs?|laid[\s-]off|lays off|job cuts|\bcut(?:s|ting)?\b.*\b(?:jobs|staff|workforce|roles|positions|employees)\b|workforce reduction|reduc\w* (?:its )?(?:workforce|staff|headcount)/i;
const NEGATED = /\b(?:no|not|never|without|none|avoid\w*|den(?:y|ies|ied))\b|n['’]t\b/i;
/** "Denied it was acquired" must not support "Acquired". */
const sameSense = (passage: string, value: string) => NEGATED.test(passage) === NEGATED.test(value);

const TESTS: Record<"stage" | "size" | "layoffs" | "news", Test> = {
  stage: (passage, value) => sameSense(passage, value) && (!/\b(?:public|ipo|listed)\b/i.test(value) || PUBLIC.test(passage)),
  size: (passage) => PEOPLE.test(passage),
  layoffs: (passage, value) => CUTS.test(passage) && sameSense(passage, value),
  news: sameSense,
};

function passageFor(source: BriefSource, value: string, { question, test }: { question: BriefQuestion; test: Test }): boolean {
  const about = isAbout(source, question);
  return passagesOf(source.title, source.text).some((passage) =>
    (about || namesCompany(passage, question.company)) && says(passage, value) && test(passage, value));
}

function dateFrom(source: BriefSource, claimed = ""): string | undefined {
  const dates = datesIn(`${source.title}\n${source.text}`);
  return [claimed, claimed.slice(0, 7)].find((date) => dates.has(date));
}

interface Reading { sources: BriefSource[]; question: BriefQuestion }

function factFrom(claim: BriefClaim | null, test: Test, { sources, question }: Reading): BriefFact | null {
  const source = claim && sourceFor(claim.source, sources, question);
  if (!claim || !source || !passageFor(source, claim.value, { question, test })) return null;
  const date = dateFrom(source, claim.date);
  return { value: claim.value, sourceUrl: source.url, sourceLabel: pageLabel(source.url), ...(date && { date }) };
}

const NAMES = /(?<!^)\b\p{Lu}[\p{L}\d]+/gu;

/** Its numbers and names are all in the sources, and so is most of its wording. */
function supported(sentence: string, cited: string): boolean {
  const numbers = numbersIn(cited);
  const stems = stemsIn(cited);
  const words = keyStems(sentence);
  const found = words.filter((word) => stems.has(word)).length;
  return [...numbersIn(sentence)].every((number) => numbers.has(number))
    && (sentence.match(NAMES) ?? []).every((name) => keyStems(name).every((word) => stems.has(word)))
    && words.length > 0 && found / words.length >= ABOUT_SHARE;
}

function aboutFrom(about: BriefAnswer["about"], { sources, question }: Reading): BriefAbout | null {
  const cited = [...new Set((about?.sources ?? []).flatMap((ref) => sourceFor(ref, sources, question) ?? []))];
  const text = cited.map((source) => `${source.title}\n${source.text}`).join("\n");
  const sentences = (about?.text.split(/(?<=[.!?])\s+/) ?? []).filter((sentence) => supported(sentence, text)).slice(0, MAX_SENTENCES);
  if (!sentences.length) return null;
  return { text: sentences.join(" "), sources: cited.slice(0, 3).map(({ url }) => ({ url, label: pageLabel(url) })) };
}

function newsFrom(news: BriefAnswer["news"], reading: Reading): BriefFact[] {
  const facts = news.flatMap(({ headline, source, date }) => factFrom({ value: headline, source, date }, TESTS.news, reading) ?? []);
  const unique = [...new Map(facts.map((fact) => [fact.value.toLowerCase(), fact])).values()];
  return unique.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).slice(0, MAX_NEWS);
}

export function checkedBrief(answer: BriefAnswer, sources: BriefSource[], question: BriefQuestion): ResearchedText {
  const reading = { sources, question };
  return {
    about: aboutFrom(answer.about, reading),
    stage: factFrom(answer.stage, TESTS.stage, reading),
    size: factFrom(answer.size, TESTS.size, reading),
    layoffs: factFrom(answer.layoffs, TESTS.layoffs, reading),
    news: newsFrom(answer.news, reading),
  };
}
