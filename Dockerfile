# The image tag must match the playwright version in package.json.
FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
RUN mkdir -p /data/profile /data/output && chown -R pwuser:pwuser /data
ENV PROFILE_DIR=/data/profile OUTPUT_DIR=/data/output
USER pwuser
ENTRYPOINT ["xvfb-run", "-a", "--server-args=-screen 0 1366x900x24", "node", "src/cli.js"]
