// Whether a page's words say what the AI claims: the same numbers, dates and key words. Pure.
import { normalizeCompany } from "@/lib/company-history";

const NUMBER = /(?:[$€£]\s?)?(\d[\d,]*(?:\.\d+)?)\s?((?:k|thousand|mm|mn|m|million|bn|b|billion)\b)?/gi;
const SCALES: Record<string, number> = { k: 1e3, thousand: 1e3, mm: 1e6, mn: 1e6, m: 1e6, million: 1e6, bn: 1e9, b: 1e9, billion: 1e9 };

/** "$60M" and "$60 million" are the same number; "$60" is not. */
export function numbersIn(text: string): Set<number> {
  return new Set([...text.matchAll(NUMBER)].map(([, digits, scale = ""]) =>
    Math.round(Number(digits.replace(/,/g, "")) * (SCALES[scale.toLowerCase()] ?? 1) * 100) / 100));
}

const CURRENCIES: [string, RegExp][] = [["$", /\$|dollar|\busd\b/i], ["€", /€|euro|\beur\b/i], ["£", /£|pound|\bgbp\b/i]];
const sameCurrency = (value: string, passage: string) => CURRENCIES.every(([symbol, found]) => !value.includes(symbol) || found.test(passage));

// Words that carry no claim of their own.
const FILLER = new Set(
  "a an the of in on at to for from and or by with as its it their they has have had is are was were be been about around roughly approximately nearly over under more than some estimated company companys business people employees employee staff raised total funding stage round so far team new".split(" "),
);

const plainWords = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").replace(/['’]s\b/g, "").toLowerCase().match(/[a-z]+/g) ?? [];

/** "opens" and "opened" are both "open"; "hires" and "hired" are both "hir". */
function stem(word: string): string {
  const cut = word.length > 4 ? word.replace(/(?:ing|ed|es|s)$/, "") : word.replace(/(?<=..[^s])s$/, "");
  return cut.length > 3 ? cut.replace(/e$/, "") : cut;
}

export const stemsIn = (text: string): Set<string> => new Set(plainWords(text).map(stem));
export const keyStems = (text: string): string[] => plainWords(text.replace(NUMBER, " ")).filter((word) => !FILLER.has(word)).map(stem);

const SERIES = /\bseries[\s-]+([a-k])\b/gi;
const seriesIn = (text: string) => [...text.matchAll(SERIES)].map((found) => found[1].toLowerCase());

/** Every number, series letter and currency in the value is in the passage. */
export function sameFigures(passage: string, value: string): boolean {
  const numbers = numbersIn(passage);
  const series = seriesIn(passage);
  return [...numbersIn(value)].every((number) => numbers.has(number))
    && seriesIn(value).every((letter) => series.includes(letter))
    && sameCurrency(value, passage);
}

/** Every number, key word, series letter and currency in the value is in the passage. A value with
 * no number or key word claims nothing that could be checked, so no passage says it. */
export function says(passage: string, value: string): boolean {
  if (!numbersIn(value).size && !keyStems(value).length) return false;
  const stems = stemsIn(passage);
  return sameFigures(passage, value) && keyStems(value).every((word) => stems.has(word));
}

const justWords = (text: string) => ` ${(text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ")} `;

/** The quote is on the page word for word. Spacing and punctuation may differ. */
export const isQuoted = (quote: string, text: string): boolean => justWords(quote).split(" ").length > 4 && justWords(text).includes(justWords(quote));

/** A page a sentence at a time, and each sentence with the next. */
export function passagesOf(title: string, text: string): string[] {
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map((line) => line.trim()).filter(Boolean);
  return [title, ...sentences, ...sentences.slice(1).map((line, i) => `${sentences[i]} ${line}`)].filter(Boolean);
}

const companyName = (company: string) => normalizeCompany(company.replace(/\([^)]*\)/g, " ")) || normalizeCompany(company);

export function namesCompany(text: string, company: string): boolean {
  const wanted = companyName(company);
  return wanted !== "" && ` ${normalizeCompany(text)} `.includes(` ${wanted} `);
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DAY = "(\\d{1,2})(?:st|nd|rd|th)?";
const YEAR = "(20\\d\\d)";

type Found = { year: string; month: string; day?: string };

/** Each way of writing a date, and which part is which. */
const DATES: [RegExp, (parts: string[]) => Found][] = [
  [/\b(20\d\d)-(\d\d)(?:-(\d\d))?\b/g, ([year, month, day]) => ({ year, month, day })],
  [new RegExp(`\\b${MONTH}\\s+(?:${DAY},?\\s+)?${YEAR}\\b`, "gi"), ([month, day, year]) => ({ year, month, day })],
  [new RegExp(`\\b${DAY}\\s+${MONTH},?\\s+${YEAR}\\b`, "gi"), ([day, month, year]) => ({ year, month, day })],
];

const two = (value: string | number) => String(value).padStart(2, "0");
const monthNumber = (month: string) => (/^\d/.test(month) ? month : two(MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1));

/** Every date the text gives, as YYYY-MM and, where it has the day, YYYY-MM-DD. */
export function datesIn(text: string): Set<string> {
  const found = DATES.flatMap(([pattern, read]) => [...text.matchAll(pattern)].map((match) => read(match.slice(1))));
  return new Set(found.flatMap(({ year, month, day }) => {
    const inMonth = `${year}-${monthNumber(month)}`;
    return day ? [inMonth, `${inMonth}-${two(day)}`] : [inMonth];
  }));
}
