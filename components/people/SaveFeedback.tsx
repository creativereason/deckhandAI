import { Button } from "@/components/ui/button";
import type { SaveState } from "@/components/people/use-save";

/** What a save came back with: a plain message, or the question about a namesake. */
export default function SaveFeedback({ state, onSamePerson }: { state: SaveState; onSamePerson: () => void }) {
  const { message, namesake, saving, submit } = state;
  if (namesake) {
    return (
      <div role="alert" className="flex flex-col gap-2 rounded-md bg-muted p-3 text-sm">
        <p>{`You already have a ${namesake.name}${namesake.title ? `, ${namesake.title}` : ""}. Is this the same person?`}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onSamePerson} disabled={saving}>Same person</Button>
          <Button type="button" size="sm" onClick={() => submit(true)} loading={saving}>Someone else</Button>
        </div>
      </div>
    );
  }
  return message ? <p role="alert" className="text-sm font-medium text-destructive">{message}</p> : null;
}
