import { aboutText, costText, plural, usd } from "@/components/ai-page/money";
import { SettingsSection } from "@/components/settings/SettingsSection";
import type { MonthlyEstimate } from "@/lib/usage-summary";

const MIN_DAYS = 7;

function Projection({ estimate }: { estimate: MonthlyEstimate }) {
  const brave = estimate.brave.costBeyondCreditUsd;
  return (
    <>
      <p className="text-xl font-semibold tabular-nums">{estimate.monthlyUsd === null ? "Price unknown" : `${aboutText(estimate.monthlyUsd)} a month`}</p>
      <p className="text-sm text-muted-foreground">For Deckhand&apos;s AI, at the pace of the last {plural(estimate.basedOnDays, "day")}.</p>
      {estimate.partial && <p className="text-sm text-muted-foreground">Some of your use has no known price, so this total is low.</p>}
      {brave > 0 && <p className="text-sm text-muted-foreground">Brave searches would add {usd(brave)} a month.</p>}
    </>
  );
}

/** A week of use before projecting a month: less says too little. */
export default function UsageEstimate({ estimate, soFarUsd }: { estimate: MonthlyEstimate; soFarUsd: number | null }) {
  return (
    <SettingsSection title="Monthly estimate">
      <div className="flex flex-col gap-1">
        {estimate.basedOnDays >= MIN_DAYS ? <Projection estimate={estimate} /> : (
          <>
            <p className="text-sm">Used so far this month: <span className="font-semibold">{costText(soFarUsd)}</span></p>
            <p className="text-sm text-muted-foreground">A monthly estimate appears after a week.</p>
          </>
        )}
      </div>
    </SettingsSection>
  );
}
