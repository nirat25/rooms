# Rooms self-host image. Build: docker build -t rooms .   Run: docker compose up
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Each package has its own lockfile. web links them with file: and needs their sources to install.
COPY packages packages
RUN for p in core engine store mcp; do npm --prefix packages/$p ci --include=dev --no-audit --no-fund; done
COPY web/package.json web/package-lock.json web/
RUN npm --prefix web ci --no-audit --no-fund
COPY web web
# web's prebuild step installs the package dependencies again (cached, fast).
RUN npm --prefix web run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    ROOMS_DATA_DIR=/data
COPY --from=build --chown=node:node /app/packages packages
COPY --from=build --chown=node:node /app/web web
COPY --chown=node:node docker/entrypoint.sh /usr/local/bin/rooms-entrypoint
RUN chmod +x /usr/local/bin/rooms-entrypoint && mkdir /data && chown node:node /data
VOLUME /data
USER node
WORKDIR /app/web
EXPOSE 3000
ENTRYPOINT ["rooms-entrypoint"]
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
