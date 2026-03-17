# Build stage
FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* pnpm-lock.yaml* ./

# Install dependencies
RUN npm install --legacy-peer-deps || npm install

# Copy source code
COPY . .

# Build Dashboard
RUN npm run build:dashboard

# Runtime stage
FROM node:22-alpine

WORKDIR /app

# Install dependencies for production
COPY package.json package-lock.json* pnpm-lock.yaml* ./
RUN npm install --production --legacy-peer-deps || npm install --production

# Copy source code
COPY . .

# Copy built assets from builder
COPY --from=builder /app/dashboard/dist ./dashboard/dist

# Expose ports
EXPOSE 3456 5173

# Start the application
CMD ["npm", "run", "dev:dashboard"]
