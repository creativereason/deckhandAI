export interface PriceSource { source: string; checkedOn: string }

const host = (url: string) => new URL(url).hostname;

/** Where the prices on screen come from, and when each was checked. */
export default function PriceSources({ sources }: { sources: PriceSource[] }) {
  const unique = [...new Map(sources.map((s) => [s.source, s])).values()];
  return (
    <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
      {unique.map(({ source, checkedOn }) => (
        <li key={source}>
          Prices from <a href={source} target="_blank" rel="noreferrer" className="break-all underline underline-offset-4">{host(source)}</a>. Checked {checkedOn}.
        </li>
      ))}
    </ul>
  );
}
