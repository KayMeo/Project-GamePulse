FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY services/analytics/package.json services/analytics/tsconfig.json ./services/analytics/
COPY services/catalog/package.json ./services/catalog/
COPY services/admin/package.json ./services/admin/
COPY frontend/package.json ./frontend/
COPY admin-ui/package.json ./admin-ui/

RUN npm ci --workspace=services/analytics --include-workspace-root=false

COPY services/analytics/src ./services/analytics/src

RUN npm run build -w services/analytics && \
    npm prune --omit=dev --workspace=services/analytics

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/services/analytics ./services/analytics

USER node
EXPOSE 3002

CMD ["node", "services/analytics/dist/server.js"]
