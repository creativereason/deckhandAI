import AgentsSettings from "@/components/AgentsSettings";
import { Code, Notice } from "@/components/settings/SettingsSection";

export default function BotsPage() {
  return (
    <div className="flex max-w-(--container-prose) flex-col gap-4">
      <Notice>
        <p>Give each bot its own key so you can choose what it can do and remove it on its own. Changes a bot makes are recorded under its name. Developers: see <Code>docs/agent-api.md</Code>.</p>
      </Notice>
      <AgentsSettings />
    </div>
  );
}
