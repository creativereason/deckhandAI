// What is out of date in lib/ai-models.json. Dependency-free, like the other script helpers.
const MAX_AGE_DAYS = 45;
const DAY_MS = 86_400_000;

const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

function defaultProblems(name, provider) {
  if (!provider.models.some((m) => m.id === provider.default)) return [`${name}: the default model ${provider.default} isn't in its models list.`];
  const retiring = provider.retiring[provider.default];
  return retiring ? [`${name}: the default model ${provider.default} shuts down on ${retiring.on}.`] : [];
}

/** @returns {string[]} one sentence per problem, empty when the catalog is current. */
export function catalogProblems(catalog, today) {
  const age = daysBetween(catalog.checkedOn, today);
  const stale = age > MAX_AGE_DAYS ? [`Prices and shutdown dates were last checked on ${catalog.checkedOn}, ${age} days ago.`] : [];
  return [...stale, ...Object.entries(catalog.providers).flatMap(([name, p]) => defaultProblems(name, p))];
}
