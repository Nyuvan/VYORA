# VYORA API + Blood runtime for Render (Linux).
# Blood is a native compiler/runtime: the local macOS binary cannot run on Linux,
# and `blood run` needs Clang 16+ at runtime. The official Linux release tarball
# for the image architecture is installed and checksum-verified during build.

FROM node:24-trixie-slim

ARG BLOOD_VERSION=0.0.23
ARG TARGETARCH

# Trixie provides glibc 2.41 and Clang 19 (Blood needs glibc 2.27+ and Clang 16+).
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl clang tar \
    && rm -rf /var/lib/apt/lists/*

# Install the pinned prebuilt Blood toolchain and verify SHA-256 + version.
RUN set -eux; \
    case "${TARGETARCH:-amd64}" in \
      amd64) blood_arch="linux-x86_64" ;; \
      arm64) blood_arch="linux-arm64" ;; \
      *) echo "Unsupported architecture: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    archive="blood-${BLOOD_VERSION}-${blood_arch}.tar.gz"; \
    base="https://github.com/anomalyco/blood/releases/download/v${BLOOD_VERSION}"; \
    mkdir -p /opt/blood; \
    curl -fsSL --retry 3 -o "/tmp/${archive}" "${base}/${archive}"; \
    curl -fsSL --retry 3 -o /tmp/SHA256SUMS.txt "${base}/SHA256SUMS.txt"; \
    (cd /tmp && grep " ${archive}$" SHA256SUMS.txt | sha256sum -c -); \
    tar -xzf "/tmp/${archive}" -C /opt/blood; \
    rm -f "/tmp/${archive}" /tmp/SHA256SUMS.txt; \
    chmod 0755 /opt/blood/blood; \
    /opt/blood/blood --version

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=10000 \
    BLOOD_BIN=/opt/blood/blood \
    HOME=/home/node

WORKDIR /app

# Install only the API's production dependencies (root + workspace lockfile).
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/package.json
RUN mkdir -p /opt/supabase
COPY deploy/supabase-root-2021-ca.pem /opt/supabase/ca.pem
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY services/api ./services/api
COPY services/blood-poc ./services/blood-poc

# Runtime verification as the unprivileged runtime user: Blood must compile,
# run the test file and execute the real engine through stdin/stdout.
RUN mkdir -p /home/node/.cache/blood && chown -R node:node /home/node/.cache
USER node
RUN cd /app/services/blood-poc \
    && /opt/blood/blood --version \
    && /opt/blood/blood check \
    && /opt/blood/blood test \
    && printf '%s' '{"field_id":"image-verify","stage":"vegetative_growth"}' \
       | /opt/blood/blood run main.blood > /tmp/blood-run-check.json \
    && node -e "const r = require('/tmp/blood-run-check.json'); if (typeof r.valid !== 'boolean') process.exit(1)" \
    && rm -f /tmp/blood-run-check.json

EXPOSE 10000

CMD ["node", "services/api/server.mjs"]
