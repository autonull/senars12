# Multi-stage build for @senars/server
# Build stage
FROM node:22-alpine AS builder

# Install pnpm (pre-installed in node:22+)
RUN npm install -g pnpm@latest

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/server/package.json ./packages/server/
COPY packages/contract/package.json ./packages/contract/
COPY packages/client/package.json ./packages/client/
COPY packages/otel/package.json ./packages/otel/
COPY packages/util/package.json ./packages/util/
COPY packages/types/package.json ./packages/types/
COPY packages/protocol/package.json ./packages/protocol/
COPY packages/tools/package.json ./packages/tools/
COPY packages/metrics/package.json ./packages/metrics/
COPY packages/memory/package.json ./packages/memory/
COPY packages/nar/package.json ./packages/nar/
COPY packages/kernel/package.json ./packages/kernel/
COPY packages/engine/package.json ./packages/engine/
COPY packages/cognitive/package.json ./packages/cognitive/
COPY packages/agent/package.json ./packages/agent/
COPY packages/dialogue/package.json ./packages/dialogue/
COPY packages/errors/package.json ./packages/errors/
COPY packages/feedback/package.json ./packages/feedback/
COPY packages/governance/package.json ./packages/governance/
COPY packages/rules/package.json ./packages/rules/
COPY packages/terms/package.json ./packages/terms/
COPY packages/rlfp/package.json ./packages/rlfp/
COPY packages/motor/package.json ./packages/motor/
COPY packages/nl/package.json ./packages/nl/
COPY packages/events/package.json ./packages/events/
COPY packages/config/package.json ./packages/config/
COPY packages/schemas/package.json ./packages/schemas/
COPY packages/generated/package.json ./packages/generated/
COPY packages/capability/package.json ./packages/capability/
COPY packages/autonomy/package.json ./packages/autonomy/
COPY packages/bag/package.json ./packages/bag/
COPY packages/bin/package.json ./packages/bin/
COPY packages/budget/package.json ./packages/budget/
COPY packages/commands/package.json ./packages/commands/
COPY packages/cooperation/package.json ./packages/cooperation/
COPY packages/cortex/package.json ./packages/cortex/
COPY packages/decision/package.json ./packages/decision/
COPY packages/drives/package.json ./packages/drives/
COPY packages/economy/package.json ./packages/economy/
COPY packages/eval/package.json ./packages/eval/
COPY packages/faculties/package.json ./packages/faculties/
COPY packages/focus/package.json ./packages/focus/
COPY packages/game/package.json ./packages/game/
COPY packages/imagination/package.json ./packages/imagination/
COPY packages/io/package.json ./packages/io/
COPY packages/learning/package.json ./packages/learning/
COPY packages/lm/package.json ./packages/lm/
COPY packages/log/package.json ./packages/log/
COPY packages/logic/package.json ./packages/logic/
COPY packages/logics/package.json ./packages/logics/
COPY packages/loop/package.json ./packages/loop/
COPY packages/meta/package.json ./packages/meta/
COPY packages/mining/package.json ./packages/mining/
COPY packages/oracles/package.json ./packages/oracles/
COPY packages/ports/package.json ./packages/ports/
COPY packages/profiles/package.json ./packages/profiles/
COPY packages/proposal/package.json ./packages/proposal/
COPY packages/query/package.json ./packages/query/
COPY packages/reason/package.json ./packages/reason/
COPY packages/reflex/package.json ./packages/reflex/
COPY packages/resources/package.json ./packages/resources/
COPY packages/rl/package.json ./packages/rl/
COPY packages/self/package.json ./packages/self/
COPY packages/state/package.json ./packages/state/
COPY packages/strategies/package.json ./packages/strategies/
COPY packages/surface/package.json ./packages/surface/
COPY packages/task/package.json ./packages/task/
COPY packages/verification/package.json ./packages/verification/
COPY packages/worlds/package.json ./packages/worlds/
COPY packages/admit/package.json ./packages/admit/
COPY packages/verification/package.json ./packages/verification/
COPY packages/ui-components/package.json ./packages/ui-components/
COPY packages/ui-webllm/package.json ./packages/ui-webllm/
COPY packages/vite-config/package.json ./packages/vite-config/
COPY packages/tsconfig/package.json ./packages/tsconfig/

# Install dependencies
RUN pnpm install --frozen-lockfile --prod=false

# Copy source code
COPY . .

# Build server
RUN pnpm --filter @senars/server build

# Production stage
FROM node:22-alpine AS runner

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create non-root user
RUN addgroup -g 1001 -S senars && \
    adduser -S senars -u 1001 -G senars

WORKDIR /app

# Copy built artifacts
COPY --from=builder --chown=senars:senars /app/packages/server/dist ./dist
COPY --from=builder --chown=senars:senars /app/packages/server/package.json ./
COPY --from=builder --chown=senars:senars /app/node_modules ./node_modules
COPY --from=builder --chown=senars:senars /app/packages/contract/dist ./packages/contract/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/client/dist ./packages/client/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/otel/dist ./packages/otel/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/util/dist ./packages/util/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/types/dist ./packages/types/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/protocol/dist ./packages/protocol/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/tools/dist ./packages/tools/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/metrics/dist ./packages/metrics/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/memory/dist ./packages/memory/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/nar/dist ./packages/nar/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/kernel/dist ./packages/kernel/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/engine/dist ./packages/engine/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/cognitive/dist ./packages/cognitive/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/agent/dist ./packages/agent/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/dialogue/dist ./packages/dialogue/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/errors/dist ./packages/errors/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/feedback/dist ./packages/feedback/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/governance/dist ./packages/governance/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/rules/dist ./packages/rules/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/terms/dist ./packages/terms/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/rlfp/dist ./packages/rlfp/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/motor/dist ./packages/motor/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/nl/dist ./packages/nl/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/events/dist ./packages/events/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/config/dist ./packages/config/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/schemas/dist ./packages/schemas/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/generated/dist ./packages/generated/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/capability/dist ./packages/capability/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/autonomy/dist ./packages/autonomy/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/bag/dist ./packages/bag/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/bin/dist ./packages/bin/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/budget/dist ./packages/budget/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/commands/dist ./packages/commands/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/cooperation/dist ./packages/cooperation/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/cortex/dist ./packages/cortex/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/decision/dist ./packages/decision/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/drives/dist ./packages/drives/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/economy/dist ./packages/economy/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/eval/dist ./packages/eval/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/faculties/dist ./packages/faculties/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/focus/dist ./packages/focus/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/game/dist ./packages/game/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/imagination/dist ./packages/imagination/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/io/dist ./packages/io/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/learning/dist ./packages/learning/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/lm/dist ./packages/lm/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/log/dist ./packages/log/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/logic/dist ./packages/logic/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/logics/dist ./packages/logics/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/loop/dist ./packages/loop/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/meta/dist ./packages/meta/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/mining/dist ./packages/mining/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/oracles/dist ./packages/oracles/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/ports/dist ./packages/ports/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/profiles/dist ./packages/profiles/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/proposal/dist ./packages/proposal/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/query/dist ./packages/query/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/reason/dist ./packages/reason/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/reflex/dist ./packages/reflex/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/resources/dist ./packages/resources/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/rl/dist ./packages/rl/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/self/dist ./packages/self/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/state/dist ./packages/state/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/strategies/dist ./packages/strategies/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/surface/dist ./packages/surface/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/task/dist ./packages/task/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/verification/dist ./packages/verification/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/worlds/dist ./packages/worlds/dist 2>/dev/null || true
COPY --from=builder --chown=senars:senars /app/packages/admit/dist ./packages/admit/dist 2>/dev/null || true

# Switch to non-root user
USER senars

# Expose ports
EXPOSE 3000 3002 9090

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/health').then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))"

# Start server
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.mjs"]