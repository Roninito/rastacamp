FROM oven/bun:1.3 AS base

WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

COPY . .

EXPOSE 3100

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD bun --eval "const r=await fetch('http://localhost:3100/health').catch(()=>null); process.exit(r?.ok ? 0 : 1)"

CMD ["bun", "run", "src/main.ts"]
