import type { FastifyInstance } from "fastify";
import type { AppDeps } from "../app.js";
import { authRoutes } from "./auth.js";
import { auditRoutes } from "./audit.js";
import { departmentRoutes } from "./departments.js";
import { invitationRoutes } from "./invitations.js";
import { roleRoutes } from "./roles.js";
import { settingRoutes } from "./settings.js";
import { userRoutes } from "./users.js";

export const routes = (deps: AppDeps) => async (app: FastifyInstance) => {
  app.get("/health", async () => ({ ok: true }));
  await authRoutes(app, deps);
  await invitationRoutes(app, deps);
  await userRoutes(app, deps);
  await departmentRoutes(app, deps);
  await roleRoutes(app, deps);
  await settingRoutes(app, deps);
  await auditRoutes(app, deps);
};
