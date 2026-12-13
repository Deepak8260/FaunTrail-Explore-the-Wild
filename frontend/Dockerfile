# FaunTrail frontend image: multi-stage. Node and all dev dependencies exist only in the build stage;
# the final image is nginx (non-root) plus the static files.
FROM node:20-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
# Baked into the bundle at build time. This is the address the BROWSER uses to reach the API (not a secret).
ARG VITE_API_BASE_URL=http://localhost:5001/api/v1
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
