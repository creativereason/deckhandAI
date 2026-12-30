import PriceSources from "@/components/ai-page/PriceSources";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { catalogCheckedOn, catalogProviders, modelsFor, priceLabel, pricingSourceFor } from "@/lib/ai-models";

const MODELS = catalogProviders.flatMap((provider) => modelsFor(provider));
const SOURCES = catalogProviders.map((provider) => ({ source: pricingSourceFor(provider), checkedOn: catalogCheckedOn }));

/** The bundled price list, for when there is no use of your own to price. */
export default function ModelPrices() {
  return (
    <SettingsSection title="Model prices" description="In US dollars. Your provider's bill is the real number.">
      <ul aria-label="Model prices" className="grid gap-2 @2xl:grid-cols-2 @5xl:grid-cols-3">
        {MODELS.map((model) => (
          <li key={model.id} className="flex flex-col gap-1 rounded-md border border-border p-3 text-sm">
            <span className="font-medium">{model.label}</span>
            <span className="text-muted-foreground">{priceLabel(model)}</span>
          </li>
        ))}
      </ul>
      <PriceSources sources={SOURCES} />
    </SettingsSection>
  );
}
