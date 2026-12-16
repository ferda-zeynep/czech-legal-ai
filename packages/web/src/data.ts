import { ProvisionSearch } from "@czech-legal-ai/core/portable";
import act326 from "@czech-legal-ai/core/data/acts/sb-1999-326.json" with { type: "json" };
import act89 from "@czech-legal-ai/core/data/acts/sb-2012-89.json" with { type: "json" };
import act250 from "@czech-legal-ai/core/data/acts/sb-2016-250.json" with { type: "json" };
import act262 from "@czech-legal-ai/core/data/acts/sb-2006-262.json" with { type: "json" };
import act435 from "@czech-legal-ai/core/data/acts/sb-2004-435.json" with { type: "json" };
import act48 from "@czech-legal-ai/core/data/acts/sb-1997-48.json" with { type: "json" };
import { MemoryStore, type ActFile } from "./memory-store.js";

/** The laws bundled into the Worker. Add a law here after ingesting it. */
export const store = new MemoryStore([act326, act89, act250, act262, act435, act48] as unknown as ActFile[]);

/**
 * The search index is built once, when the Worker starts (global scope),
 * so answering a question stays within the Worker's per-request CPU limit.
 */
export const search = new ProvisionSearch(store);
for (const v of store.versions()) search.preload(v.act, v.versionDate, v.provisions);
