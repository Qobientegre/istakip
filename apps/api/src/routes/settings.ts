import { SETTINGS } from "@istakip/shared";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { parse, type AppDeps } from "../app.js";
import { roles, settings } from "../db/schema.js";
import { ensure, HttpError } from "../services/access.js";
import { audit } from "../services/audit.js";
import { getSettings, validateSetting } from "../services/settings.js";

const putBody = z.object({ values: z.record(z.string(), z.unknown()) });

export async function settingRoutes(app: FastifyInstance, deps: AppDeps) {
  const { db } = deps;

  app.get("/settings", async request => {
    ensure(request.auth, "rules.manage");
    return { definitions: SETTINGS, values: await getSettings(db) };
  });

  app.put("/settings", async request => {
    const auth = ensure(request.auth, "rules.manage");
    const { values } = parse(putBody, request.body);
    const roleKeys = (await db.select({ key: roles.key }).from(roles)).map(r => r.key);
    for (const [key, value] of Object.entries(values)) {
      const error = validateSetting(key, value, roleKeys);
      if (error) throw new HttpError(400, `${key}: ${error}`);
    }
    const before = await getSettings(db);
    for (const [key, value] of Object.entries(values)) {
      await db.insert(settings).values({ key, value, updatedBy: auth.user.id })
        .onConflictDoUpdate({ target: settings.key, set: { value, updatedBy: auth.user.id, updatedAt: new Date() } });
    }
    await audit(db, { actorId: auth.user.id, action: "settings.changed", targetType: "settings", adminOnly: true,
      details: { before: Object.fromEntries(Object.keys(values).map(k => [k, before[k]])), after: values } });
    return { values: await getSettings(db) };
  });
}
