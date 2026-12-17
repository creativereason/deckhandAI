// The canonical mapping from committed sample fixtures to the data-repo files
// they seed, used by scripts/init-sample-repo.mjs (first-time repo setup).
// The hosted demo runs on Supabase and resets with `pnpm demo:reset` instead.
export const SAMPLE_DATA_FILES = [
  { src: "data/jobs.sample.json", dest: "data/jobs.json" },
  { src: "data/config.sample.json", dest: "data/config.json" },
  { src: "data/profile.sample.json", dest: "data/profile.json" },
  { src: "data/scrape-targets.sample.json", dest: "data/scrape-targets.json" },
];
