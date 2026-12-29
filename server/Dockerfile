FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

# Install only production dependencies (layer is cached until package files change)
COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

# Run as the non-root "node" user that ships with the image
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:5000/api/health || exit 1
CMD ["node", "src/server.js"]
