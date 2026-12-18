# CMUL Life API production image
FROM node:22-alpine AS build
RUN npm install -g pnpm@10.9.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile --filter @cmul/api...
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY content content
RUN rm -f apps/api/*.tsbuildinfo && pnpm --filter @cmul/shared build && pnpm --filter @cmul/api build
RUN pnpm prune --prod

FROM node:22-alpine AS runner
ENV NODE_ENV=production
ENV PORT=4310
ENV DATA_DIR=/data
WORKDIR /app
COPY --from=build /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/content ./content
RUN chmod -R a+rX /app && mkdir -p /data && chown -R node:node /data
EXPOSE 4310
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" >/dev/null || exit 1
USER node
CMD ["node", "apps/api/dist/main.js"]
