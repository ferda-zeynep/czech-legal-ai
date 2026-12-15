import type { Act, ActId, ActVersion, Provision, ProvisionStore } from "@czech-legal-ai/core/portable";

/** File format of packages/core/data/acts/*.json (the same files JsonFileStore reads) */
export interface ActFile {
  act: Act;
  versions: Array<{
    effectiveFrom: string;
    effectiveTo?: string;
    type: ActVersion["type"];
    eli: string;
    provisions: Array<Omit<Provision, "actId" | "versionDate">>;
  }>;
}

/** Laws held in memory: the Worker has no file system, so the JSON is bundled into it. */
export class MemoryStore implements ProvisionStore {
  private readonly files = new Map<ActId, ActFile>();
  private readonly provisionCache = new Map<string, Provision[]>();

  constructor(files: ActFile[]) {
    for (const f of files) this.files.set(f.act.id, f);
  }

  /** Every stored law version with its provisions, for building the search index up front */
  *versions(): Generator<{ act: Act; versionDate: string; provisions: Provision[] }> {
    for (const f of this.files.values()) {
      for (const v of f.versions) {
        yield { act: f.act, versionDate: v.effectiveFrom, provisions: this.provisionsOf(f.act.id, v.effectiveFrom) };
      }
    }
  }

  private provisionsOf(actId: ActId, versionDate: string): Provision[] {
    const key = `${actId}@${versionDate}`;
    let list = this.provisionCache.get(key);
    if (!list) {
      const version = this.files.get(actId)?.versions.find((v) => v.effectiveFrom === versionDate);
      list = version ? version.provisions.map((p) => ({ actId, versionDate, ...p })) : [];
      this.provisionCache.set(key, list);
    }
    return list;
  }

  async listActIds(): Promise<ActId[]> {
    return [...this.files.keys()].sort();
  }

  async getAct(actId: ActId) {
    return this.files.get(actId)?.act;
  }

  async getVersions(actId: ActId): Promise<ActVersion[]> {
    const file = this.files.get(actId);
    if (!file) return [];
    return file.versions.map(({ provisions: _p, ...v }) => ({ actId, ...v }));
  }

  async getProvisions(actId: ActId, versionDate: string): Promise<Provision[]> {
    return this.provisionsOf(actId, versionDate);
  }
}
