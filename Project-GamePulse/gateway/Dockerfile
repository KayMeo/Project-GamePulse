FROM node:22-alpine AS frontend-build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY frontend/package.json ./frontend/
COPY services/catalog/package.json ./services/catalog/
COPY services/analytics/package.json ./services/analytics/

RUN npm ci --workspace=frontend --include-workspace-root=false
COPY frontend ./frontend
RUN npm run build -w frontend

FROM caddy:2-alpine
COPY --from=frontend-build /app/frontend/dist /srv/frontend
COPY gateway/Caddyfile /etc/caddy/Caddyfile
