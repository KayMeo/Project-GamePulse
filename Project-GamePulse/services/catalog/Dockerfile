FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY services/catalog/package.json services/catalog/tsconfig.json ./services/catalog/
COPY frontend/package.json ./frontend/
COPY services/analytics/package.json ./services/analytics/

RUN npm ci --workspace=services/catalog --include-workspace-root=false
COPY services/catalog/src ./services/catalog/src
RUN npm run build -w services/catalog && npm prune --omit=dev --workspace=services/catalog

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/services/catalog/package.json ./services/catalog/package.json
COPY --from=build /app/services/catalog/dist ./services/catalog/dist

USER node
EXPOSE 3001
CMD ["node", "services/catalog/dist/server.js"]
