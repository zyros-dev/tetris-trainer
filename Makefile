.PHONY: setup check test

FRONTEND := src/frontend

setup:
	cd $(FRONTEND) && npm ci

check:
	cd $(FRONTEND) && npx tsc && npx eslint .
	cd src/cli && test -z "$$(gofmt -l .)" && go vet ./...
	cd src/cli && go build -o ../../bin/nocomments ./nocomments
	git ls-files -co --exclude-standard | sort -u | while read -r f; do test ! -f "$$f" || echo "$$f"; done | xargs ./bin/nocomments

test:
	cd $(FRONTEND) && npm test
	cd src/cli && go test ./...
