FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production PORT=3100 WEB_DIST=/app/apps/web/dist
WORKDIR /app
# tsx is retained for migration and operator CLI; build tools are not network-exposed.
COPY --from=build --chown=node:node /app /app
RUN chmod +x scripts/container-start.sh
USER node
EXPOSE 3100
HEALTHCHECK --interval=20s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:3100/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["sh", "scripts/container-start.sh"]
