FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production ADMIN_STATIC_DIR=/app/admin MIGRATIONS_DIR=/app/drizzle
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/apps/api/package.json apps/api/
COPY --from=build /app/apps/admin/package.json apps/admin/
RUN npm ci --omit=dev -w @istakip/api --include-workspace-root=false && npm cache clean --force
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/drizzle ./drizzle
COPY --from=build /app/apps/admin/dist ./admin
USER node
EXPOSE 8788
CMD ["node", "dist/server.js"]
