# FaunTrail backend image: multi-stage, distroless runtime.
# Stage 1 installs production dependencies on Debian (glibc), because the runtime image is glibc too
# (bcrypt ships a prebuilt glibc binary). Nothing from this stage except node_modules reaches the final image.
FROM node:20-bookworm-slim AS deps
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Stage 2: distroless Node 20 - no shell, no package manager, runs as a non-root user.
FROM gcr.io/distroless/nodejs20-debian12:nonroot
ENV NODE_ENV=production
WORKDIR /app/backend
COPY --from=deps /app/backend/node_modules ./node_modules
COPY backend/package.json ./
COPY backend/src ./src
# The seed reads animal data and photos from ../../../database/seeds relative to src/database.
COPY database /app/database
EXPOSE 5000
# The image's entrypoint is `node`, so CMD is just the script. One-off jobs override it, e.g. `src/database/migrate.js`.
CMD ["src/server.js"]
