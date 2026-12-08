# Stage 1: Build Inertia React + Tailwind CSS v4 frontend assets
FROM node:22-bookworm-slim AS frontend-builder
WORKDIR /src

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json vite.config.ts ./
COPY resources ./resources
COPY public ./public
RUN npm run build

# Stage 2: Build static Linux amd64 Go binary
FROM golang:bookworm AS go-builder
WORKDIR /src
ENV GOTOOLCHAIN=auto
ENV CGO_ENABLED=0

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN GOOS=linux GOARCH=amd64 go build -ldflags="-s -w" -o /out/examsync-cbt .

# Stage 3: Minimal production runtime image
FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata wget

WORKDIR /app
COPY --from=go-builder /out/examsync-cbt /app/examsync-cbt
COPY --from=frontend-builder /src/public /app/public
RUN mkdir -p /app/storage/app/private/questions /app/storage/framework

ENV APP_ENV=production
ENV APP_DEBUG=false
ENV TZ=Asia/Makassar

EXPOSE 8090

HEALTHCHECK --interval=20s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8090/up >/dev/null 2>&1 || exit 1

CMD ["/app/examsync-cbt", "serve", "--host", "0.0.0.0", "--port", "8090"]
