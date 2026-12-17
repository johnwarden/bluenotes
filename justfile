set shell := ["bash", "-euo", "pipefail", "-c"]

import "production-vars.just"

# List recipes
default:
	@just --list

# Lint (oxlint)
lint:
	pnpm lint --quiet

# Typecheck iOS, Android, and web
typecheck:
	pnpm typecheck

# Run the web app (Expo on port 19006)
web:
	pnpm web

# Web Community Notes smoke (Selenium). Does not replace Maestro (__e2e__).
selenium *args:
	./scripts/run-selenium.sh {{args}}

# Same suite against production Blue Notes
selenium-prod *args:
	BASE_URL=https://bluenotes.social ./scripts/run-selenium.sh {{args}}

# Open the iOS Simulator (macOS only)
ios-simulator:
	open -a Simulator.app

# Run the iOS app
ios:
	npx expo run:ios

# Install locked JS deps (root + bskyembed)
deps:
	pnpm install --frozen-lockfile
	cd bskyembed && pnpm install --frozen-lockfile

# Scan the social-app lock document (last YAML doc in root pnpm-lock.yaml).
# Findings are advisory; coverage (thousands of packages, not 19) is the gate.
osv-scan *args:
	python3 scripts/osv-scan-app-lock.py scan {{args}}

# Build and serve bskyweb against public AppView
bskyweb:
	cd bskyweb/; go mod tidy; go build -v -tags timetzdata -o bskyweb ./cmd/bskyweb; ./bskyweb serve --appview-host=https://public.api.bsky.app

# Unit tests
test:
	pnpm test

# Every CI gate this justfile can run
check: lint typecheck test

# =============================================================================
# PRODUCTION DEPLOYMENT (Fly.io) — do not run from this probe
# =============================================================================

release:
	./prepare-release-interactive.sh

prod-env:
	@echo "🔧 Environment variables status:"
	@echo "EXPO_PUBLIC_ENV: {{EXPO_PUBLIC_ENV}}"
	@echo "EXPO_PUBLIC_RELEASE_VERSION: {{EXPO_PUBLIC_RELEASE_VERSION}}"
	@echo "EXPO_PUBLIC_BUNDLE_IDENTIFIER: {{EXPO_PUBLIC_BUNDLE_IDENTIFIER}}"
	@echo "EXPO_PUBLIC_SENTRY_DSN: {{EXPO_PUBLIC_SENTRY_DSN}}"
	@echo "EXPO_PUBLIC_CHAT_PROXY_DID: {{EXPO_PUBLIC_CHAT_PROXY_DID}}"
	@echo "EXPO_PUBLIC_BLUESKY_PROXY_DID: {{EXPO_PUBLIC_BLUESKY_PROXY_DID}}"
	@echo "ATP_APPVIEW_HOST: {{ATP_APPVIEW_HOST}}"
	@echo "DOMAIN: {{DOMAIN}}"
	@echo "GEOLOCATION_URL: {{GEOLOCATION_URL}}"

deploy:
	@echo "🚀 Deploying Bluenotes to Fly.io..."
	fly deploy \
		--build-arg EXPO_PUBLIC_ENV={{EXPO_PUBLIC_ENV}} \
		--build-arg EXPO_PUBLIC_RELEASE_VERSION={{EXPO_PUBLIC_RELEASE_VERSION}} \
		--build-arg EXPO_PUBLIC_BUNDLE_IDENTIFIER={{EXPO_PUBLIC_BUNDLE_IDENTIFIER}} \
		--build-arg EXPO_PUBLIC_SENTRY_DSN={{EXPO_PUBLIC_SENTRY_DSN}} \
		--build-arg EXPO_PUBLIC_CHAT_PROXY_DID={{EXPO_PUBLIC_CHAT_PROXY_DID}} \
		--build-arg EXPO_PUBLIC_BLUESKY_PROXY_DID={{EXPO_PUBLIC_BLUESKY_PROXY_DID}} \
		--env ATP_APPVIEW_HOST={{ATP_APPVIEW_HOST}} \
		--env OGCARD_HOST={{OGCARD_HOST}} \
		--env LINK_HOST={{LINK_HOST}} \
		--env DEBUG={{DEBUG}} \
		--env DOMAIN={{DOMAIN}} \
		--env CORS_ALLOWED_ORIGINS={{CORS_ALLOWED_ORIGINS}} \
		--env STATIC_CDN_HOST={{STATIC_CDN_HOST}} \
		--env BSKY_CANONICAL_INSTANCE={{BSKY_CANONICAL_INSTANCE}} \
		--env ROBOTS_DISALLOW_ALL={{ROBOTS_DISALLOW_ALL}} \
		--env GOLOG_LOG_LEVEL={{GOLOG_LOG_LEVEL}} \
		--env GEOLOCATION_URL={{GEOLOCATION_URL}}
