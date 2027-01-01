// The readable part of a web page. Menus and footers would use up the reading limit before the article starts.
import { plainText } from "@/lib/company-boards-parse";

const ENOUGH = 200;
const OUTSIDE = ["nav", "footer", "aside"];

/** From the opening tag to its closing one. Plain searching, so a hostile page can't make it slow. */
function withoutPart(html: string, lower: string, tag: string): string {
  const kept: string[] = [];
  let from = 0;
  for (;;) {
    const open = lower.indexOf(`<${tag}`, from);
    const close = open < 0 ? -1 : lower.indexOf(`</${tag}>`, open);
    if (close < 0) return [...kept, html.slice(from)].join(" ");
    kept.push(html.slice(from, open));
    from = close + tag.length + 3;
  }
}

// Only ASCII is lowered, so positions stay the same as in the page.
const lowered = (html: string) => html.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());

function mainPart(html: string): string {
  const lower = lowered(html);
  const open = lower.indexOf("<main");
  const close = lower.lastIndexOf("</main>");
  return open >= 0 && close > open ? html.slice(open, close) : html;
}

function description(html: string): string {
  const tag = (html.slice(0, 200_000).match(/<meta\b[^<>]{0,2000}>/gi) ?? []).find((meta) => /(?:name|property)=["'](?:og:)?description["']/i.test(meta));
  return plainText(/content="([^"]*)"|content='([^']*)'/i.exec(tag ?? "")?.slice(1).find(Boolean) ?? "");
}

/** What the page says about itself, then its article. */
export function pageText(html: string, limit: number): string {
  const whole = html.replace(/<!--[^]*?(?:-->|$)/g, " ").replace(/\sdata-mw='[^']*'/g, "");
  const article = plainText(OUTSIDE.reduce((rest, tag) => withoutPart(rest, lowered(rest), tag), mainPart(whole)), html.length);
  const text = article.length >= ENOUGH ? article : plainText(whole, html.length);
  return [description(whole), text].filter(Boolean).join("\n").slice(0, limit);
}
