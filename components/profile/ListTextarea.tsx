"use client";
import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { linesToBullets } from "@/lib/resume-format";

type Separator = "lines" | "commas";

const parsers: Record<Separator, (text: string) => string[]> = {
  lines: linesToBullets,
  commas: (text) => text.split(",").map((x) => x.trim()).filter(Boolean),
};
const joiners: Record<Separator, string> = { lines: "\n", commas: ", " };
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

type Props = Omit<React.ComponentProps<typeof Textarea>, "value" | "onChange"> & {
  value: string[];
  onChange: (value: string[]) => void;
  separator: Separator;
};

/**
 * A textarea for a list, one item per line or comma-separated. It keeps what the person typed,
 * so a trailing comma or a new empty line stays while they type the next item.
 */
export function ListTextarea({ value, onChange, separator, ...rest }: Props) {
  const parse = parsers[separator];
  const [draft, setDraft] = useState(value.join(joiners[separator]));
  // A change from outside (a resume import, a load) replaces the draft.
  if (!same(parse(draft), parse(value.join(joiners[separator])))) setDraft(value.join(joiners[separator]));
  return (
    <Textarea
      {...rest}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(parse(e.target.value));
      }}
    />
  );
}
