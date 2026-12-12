.PHONY: all install test coverage lint format format-check build dev preview clean help

# Default target: everything CI gates on.
all: install format-check lint coverage

# Install the exact dependency versions recorded in package-lock.json
install:
	npm ci

# Run tests
test:
	npm test

# Run tests with coverage; fails below the floor set in jest.config.cjs
coverage:
	npm run coverage

# Run linter; any warning is an error
lint:
	npm run lint

# Rewrite files in place to the project formatting
format:
	npm run format

# Check formatting without changing anything
format-check:
	npm run format:check

# Build for production
build:
	npm run build

# Run development server
dev:
	npm run dev

# Preview production build
preview:
	npm run preview

# Clean build artifacts
clean:
	rm -rf dist/
	rm -rf coverage/
	rm -rf node_modules/.cache/

# Help target
help:
	@echo "Available targets:"
	@echo "  all          - Install, then run every check CI runs"
	@echo "  install      - Install the locked npm dependencies"
	@echo "  test         - Run test suite"
	@echo "  coverage     - Run tests and enforce the coverage floor"
	@echo "  lint         - Run ESLint (warnings are errors)"
	@echo "  format       - Format sources with Prettier"
	@echo "  format-check - Check formatting with Prettier"
	@echo "  build        - Build for production"
	@echo "  dev          - Run development server"
	@echo "  preview      - Preview production build"
	@echo "  clean        - Remove build artifacts"
	@echo "  help         - Show this help message"
