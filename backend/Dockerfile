# Stage 1: Install production dependencies only
FROM node:22-alpine AS deps

WORKDIR /app

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Stage 2: Minimal non-root runtime image
FROM node:22-alpine AS runtime

ENV NODE_ENV=production \
    PORT=4000 \
    TERRAFORM_DIR=/app/terraform

WORKDIR /app

# Remove bundled npm/npx from runtime image to reduce attack surface and CVEs
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node backend/package.json ./
COPY --chown=node:node backend/src ./src

# Package non-sensitive Terraform definitions and optional sanitized LocalStack plan summary
COPY --chown=node:node terraform/modules ./terraform/modules
COPY --chown=node:node terraform/environments/dev/*.tf ./terraform/environments/dev/
COPY --chown=node:node terraform/environments/localstack/*.tf terraform/environments/localstack/plan-summary.jso[n] ./terraform/environments/localstack/

USER node

EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
