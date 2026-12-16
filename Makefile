COMPOSE := docker compose

.PHONY: deploy watch build status logs down

# Build changed images, recreate the affected containers, and wait for health checks.
deploy:
	$(COMPOSE) up -d --build --wait --remove-orphans

# Deploy once, then rebuild and recreate API/Nginx automatically on source changes.
# Ctrl+C stops the watcher while the detached application keeps running.
watch:
	$(COMPOSE) up -d --build --wait --remove-orphans
	$(COMPOSE) watch --no-up api nginx

build:
	$(COMPOSE) build api nginx

status:
	$(COMPOSE) ps

logs:
	$(COMPOSE) logs -f api nginx

down:
	$(COMPOSE) down
