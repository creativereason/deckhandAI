// Split out from lib/config.ts so client components can import config types
// (AppConfig, ExportStyle, etc.) and pure helpers without pulling in
// lib/github.ts — which is server-only (it now also reaches into
// lib/demo-fixtures.ts, which touches Node's `fs`). Bundling that into a
// client component breaks the build.
import { readDataFile, writeDataFile } from "@/lib/data-store";
import type { AppConfig } from "@/lib/config";

const CONFIG_PATH = "data/config.json";

// What each backend says when no config was ever saved.
const NEVER_SAVED = /^GitHub read error 404|^Document "config" not found/;

/** The saved config, {} when none was ever saved, null when it can't be read. */
export async function readSavedConfig(): Promise<AppConfig | null> {
  try {
    return JSON.parse(await readDataFile(CONFIG_PATH)) as AppConfig;
  } catch (err) {
    return err instanceof Error && NEVER_SAVED.test(err.message) ? {} : null;
  }
}

/** Never fails: {} when the config can't be read. Anything that saves must use readSavedConfig. */
export async function readConfig(): Promise<AppConfig> {
  try {
    const raw = await readDataFile(CONFIG_PATH);
    return JSON.parse(raw) as AppConfig;
  } catch {
    return {};
  }
}

export async function writeConfig(data: AppConfig): Promise<void> {
  await writeDataFile(CONFIG_PATH, JSON.stringify(data, null, 2), "Update config.json");
}
