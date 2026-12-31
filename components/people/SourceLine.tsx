/** "reason · source", as plain text. Only an http(s) address becomes a link. */
export default function SourceLine({ parts, url, label }: { parts: string[]; url: string; label: string }) {
  const text = parts.filter(Boolean).join(" · ");
  const linked = /^https?:\/\//i.test(url);
  if (!text && !linked) return null;
  return (
    <p className="text-xs break-words text-muted-foreground">
      {text}
      {linked && text && " · "}
      {linked && <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-4">{label || "Source"}</a>}
    </p>
  );
}
