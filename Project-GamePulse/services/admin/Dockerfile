FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY services/admin/package.json services/admin/tsconfig.json ./services/admin/
COPY services/catalog/package.json ./services/catalog/
COPY services/analytics/package.json ./services/analytics/
COPY frontend/package.json ./frontend/
COPY admin-ui/package.json ./admin-ui/

RUN npm ci --workspace=services/admin --include-workspace-root=false

COPY services/admin/src ./services/admin/src

RUN npm run build -w services/admin && \
    npm prune --omit=dev --workspace=services/admin

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/services/admin ./services/admin

USER node
EXPOSE 3003

CMD ["node", "services/admin/dist/server.js"]