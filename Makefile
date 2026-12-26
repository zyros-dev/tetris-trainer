.PHONY: setup check

FRONTEND := src/frontend

setup: ## Install everything the project needs
	cd $(FRONTEND) && npm ci

check: ## Static analysis
	cd $(FRONTEND) && npx tsc && npx eslint .
	cd src/cli && test -z "$$(gofmt -l .)" && go vet ./...
