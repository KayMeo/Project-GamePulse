FROM node:25-alpine AS frontend-build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY frontend/package.json ./frontend/
COPY admin-ui/package.json ./admin-ui/
COPY services/catalog/package.json ./services/catalog/
COPY services/analytics/package.json ./services/analytics/
COPY services/admin/package.json ./services/admin/

RUN npm ci \
    --workspace=frontend \
    --workspace=admin-ui \
    --include-workspace-root=false

COPY frontend ./frontend
COPY admin-ui ./admin-ui

RUN npm run build -w frontend && \
    npm run build -w admin-ui

FROM caddy:2-alpine

COPY --from=frontend-build /app/frontend/dist /srv/frontend
COPY --from=frontend-build /app/admin-ui/dist /srv/admin

COPY gateway/Caddyfile /etc/caddy/Caddyfile