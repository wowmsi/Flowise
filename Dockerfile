# Build local monorepo image
# docker build --no-cache -t  flowise .

# Run image
# docker run -d -p 3000:3000 flowise

FROM node:20-alpine
RUN apk add --update libc6-compat python3 make g++
# needed for pdfjs-dist
RUN apk add --no-cache build-base cairo-dev pango-dev

# Install Chromium
RUN apk add --no-cache chromium

# Install curl and netcat for health checks and diagnostics
# Fixes: https://github.com/FlowiseAI/Flowise/issues/4126
RUN apk add --no-cache curl netcat-openbsd

#install PNPM globaly
RUN npm install -g pnpm

ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

ENV NODE_OPTIONS=--max-old-space-size=8192

WORKDIR /usr/src

# Copy app source
COPY . .

# Disable strict SSL for dependency installation (build-time only)
RUN npm config set strict-ssl false && \
    pnpm config set strict-ssl false && \
    pnpm install

RUN pnpm build

# Copy error logging wrapper
COPY startup-wrapper.js /usr/src/

EXPOSE 3000

# Create diagnostic startup script
RUN cat > /usr/src/startup.sh <<'EOF'
#!/bin/sh
echo "========================================="
echo "🔍 Flowise Startup Diagnostics"
echo "========================================="
echo "Date: $(date)"
echo "Node version: $(node --version)"
echo "Working directory: $(pwd)"
echo "Architecture: $(uname -m)"
echo ""
echo "=== Checking Required Files ==="
if [ -f "packages/server/dist/server/src/index.js" ]; then
  echo "✅ index.js exists"
  ls -lh packages/server/dist/server/src/index.js
else
  echo "❌ index.js NOT FOUND"
  echo "Contents of packages/server/dist/:"
  ls -la packages/server/dist/ || echo "dist folder not found"
  exit 1
fi
echo ""
echo "=== Environment Variables ==="
echo "PORT=${PORT:-not set}"
echo "DATABASE_TYPE=${DATABASE_TYPE:-not set}"
echo "DATABASE_HOST=${DATABASE_HOST:-not set}"
echo "DATABASE_PORT=${DATABASE_PORT:-not set}"
echo "REDIS_HOST=${REDIS_HOST:-not set}"
echo "REDIS_PORT=${REDIS_PORT:-not set}"
echo "MODE=${MODE:-not set}"
echo "S3_STORAGE_BUCKET_NAME=${S3_STORAGE_BUCKET_NAME:-not set}"
echo "S3_STORAGE_REGION=${S3_STORAGE_REGION:-not set}"
echo "STORAGE_TYPE=${STORAGE_TYPE:-not set}"
echo ""
if [ ! -z "$DATABASE_HOST" ] && [ ! -z "$DATABASE_PORT" ]; then
  echo "=== Testing Database Connection ==="
  if nc -zv -w 5 $DATABASE_HOST $DATABASE_PORT 2>&1; then
    echo "✅ Database reachable at $DATABASE_HOST:$DATABASE_PORT"
  else
    echo "⚠️  Database NOT reachable at $DATABASE_HOST:$DATABASE_PORT"
  fi
  echo ""
fi
if [ ! -z "$REDIS_HOST" ] && [ ! -z "$REDIS_PORT" ]; then
  echo "=== Testing Redis Connection ==="
  if nc -zv -w 5 $REDIS_HOST $REDIS_PORT 2>&1; then
    echo "✅ Redis reachable at $REDIS_HOST:$REDIS_PORT"
  else
    echo "⚠️  Redis NOT reachable at $REDIS_HOST:$REDIS_PORT"
  fi
  echo ""
fi
echo "========================================="
echo "🚀 Starting Flowise Application with Error Wrapper"
echo "========================================="
echo "Executing: node startup-wrapper.js"
echo "Current working directory: $(pwd)"
echo "Node path: $(which node)"
echo ""

# Start Node.js with error wrapper (will exit on error)
exec node startup-wrapper.js 2>&1
EOF

RUN chmod +x /usr/src/startup.sh

# Use diagnostic startup script
CMD ["/usr/src/startup.sh"]
