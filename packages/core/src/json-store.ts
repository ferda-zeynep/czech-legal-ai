import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Act, ActId, ActVersion, Provision, ProvisionStore } from "./types.js";

/** File format of data/acts/*.json */
interface ActFile {
  act: Act;
  versions: Array<{
    effectiveFrom: string;
    effectiveTo?: string;
    type: ActVersion["type"];
    eli: string;
    provisions: Array<Omit<Provision, "actId" | "versionDate">>;
  }>;
}

/** Default data folder shipped with the package: packages/core/data/acts */
export const DEFAULT_DATA_DIR = fileURLToPath(new URL("../data/acts/", import.meta.url));

/** "sb/1999/326" -> "sb-1999-326.json" */
export function actFileName(actId: ActId): string {
  return `${actId.replaceAll("/", "-")}.json`;
}

/** Reads one JSON file per act. Good enough for fixtures and a handful of acts. */
export class JsonFileStore implements ProvisionStore {
  private cache = new Map<ActId, ActFile | null>();

  constructor(private readonly dataDir: string = DEFAULT_DATA_DIR) {}

  private async load(actId: ActId): Promise<ActFile | null> {
    if (this.cache.has(actId)) return this.cache.get(actId)!;
    let file: ActFile | null = null;
    try {
      const raw = await readFile(join(this.dataDir, actFileName(actId)), "utf8");
      file = JSON.parse(raw) as ActFile;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
    this.cache.set(actId, file);
    return file;
  }

  /** "sb-1999-326.json" -> "sb/1999/326" for every file in the data folder */
  async listActIds(): Promise<ActId[]> {
    const files = await readdir(this.dataDir);
    return files
      .filter((f) => /^[a-z]+-\d{4}-\d+\.json$/.test(f))
      .map((f) => f.slice(0, -".json".length).replaceAll("-", "/"))
      .sort();
  }

  async getAct(actId: ActId) {
    return (await this.load(actId))?.act;
  }

  async getVersions(actId: ActId): Promise<ActVersion[]> {
    const file = await this.load(actId);
    if (!file) return [];
    return file.versions.map(({ provisions: _p, ...v }) => ({ actId, ...v }));
  }

  async getProvisions(actId: ActId, versionDate: string): Promise<Provision[]> {
    const file = await this.load(actId);
    const version = file?.versions.find((v) => v.effectiveFrom === versionDate);
    if (!version) return [];
    return version.provisions.map((p) => ({ actId, versionDate, ...p }));
  }
}
