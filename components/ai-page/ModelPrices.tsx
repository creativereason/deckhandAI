import PriceSources from "@/components/ai-page/PriceSources";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { catalogCheckedOn, catalogProviders, modelsFor, priceLabel, pricingSourceFor } from "@/lib/ai-models";

const MODELS = catalogProviders.flatMap((provider) => modelsFor(provider));
const SOURCES = catalogProviders.map((provider) => ({ source: pricingSourceFor(provider), checkedOn: catalogCheckedOn }));

/** The bundled price list, for when there is no use of your own to price. */
export default function ModelPrices() {
  return (
    <SettingsSection title="Model prices" description="In US dollars. Your provider's bill is the real number.">
      <ListGroup aria-label="Model prices">
        {MODELS.map((model) => (
          <ListRow key={model.id} title={model.label}>
            <p className="text-sm text-muted-foreground">{priceLabel(model)}</p>
          </ListRow>
        ))}
      </ListGroup>
      <PriceSources sources={SOURCES} />
    </SettingsSection>
  );
}
