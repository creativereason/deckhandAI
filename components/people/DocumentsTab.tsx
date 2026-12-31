import Link from "next/link";
import AIGenerationCard from "@/components/AIGenerationCard";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";

interface Props {
  company: string;
  role: string;
  url?: string;
  hasProfile: boolean;
}

/** The generate card shows nothing without a profile, which would leave this tab blank. */
export default function DocumentsTab(props: Props) {
  if (props.hasProfile) return <AIGenerationCard {...props} />;
  return (
    <Card padding="none">
      <EmptyState compact title="Add your experience first" description="Deckhand writes resumes and letters from your profile."
        action={<Link href="/settings" className={buttonVariants({ variant: "outline" })}>Open Settings</Link>} />
    </Card>
  );
}
