"use client";
import { useState } from "react";
import ModelSettings from "@/components/settings/ModelSettings";
import WebSearchSettings from "@/components/ai-page/WebSearchSettings";

export default function AiSetupPage() {
  // The search choice depends on the saved provider, so it reloads after the model is saved.
  const [version, setVersion] = useState(0);
  return (
    <div className="flex max-w-(--container-prose) flex-col gap-6">
      <ModelSettings onSaved={() => setVersion((v) => v + 1)} />
      <WebSearchSettings key={version} />
    </div>
  );
}
