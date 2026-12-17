import { ProvisionSearch } from "@czech-legal-ai/core/portable";
import act326 from "@czech-legal-ai/core/data/acts/sb-1999-326.json" with { type: "json" };
import act89 from "@czech-legal-ai/core/data/acts/sb-2012-89.json" with { type: "json" };
import act250 from "@czech-legal-ai/core/data/acts/sb-2016-250.json" with { type: "json" };
import act262 from "@czech-legal-ai/core/data/acts/sb-2006-262.json" with { type: "json" };
import act435 from "@czech-legal-ai/core/data/acts/sb-2004-435.json" with { type: "json" };
import act48 from "@czech-legal-ai/core/data/acts/sb-1997-48.json" with { type: "json" };
import act586 from "@czech-legal-ai/core/data/acts/sb-1992-586.json" with { type: "json" };
import act589 from "@czech-legal-ai/core/data/acts/sb-1992-589.json" with { type: "json" };
import act455 from "@czech-legal-ai/core/data/acts/sb-1991-455.json" with { type: "json" };
import act500 from "@czech-legal-ai/core/data/acts/sb-2004-500.json" with { type: "json" };
import act186 from "@czech-legal-ai/core/data/acts/sb-2013-186.json" with { type: "json" };
import act325 from "@czech-legal-ai/core/data/acts/sb-1999-325.json" with { type: "json" };
import { MemoryStore, type ActFile } from "./memory-store.js";

/** The laws bundled into the Worker. Add a law here after ingesting it. */
export const store = new MemoryStore([
  act326, act89, act250, act262, act435, act48,
  act586, act589, act455, act500, act186, act325,
] as unknown as ActFile[]);

/**
 * The search index is built once, when the Worker starts (global scope),
 * so answering a question stays within the Worker's per-request CPU limit.
 */
export const search = new ProvisionSearch(store);
for (const v of store.versions()) search.preload(v.act, v.versionDate, v.provisions);
