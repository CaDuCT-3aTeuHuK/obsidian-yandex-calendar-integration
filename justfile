default:
    @just --list

# Deploy to the local second_brain vault — for development purposes
deploy-dev:
    bash scripts/deploy-to-second-brain.sh

# Install dependencies, including devDependencies even with NODE_ENV=production
install:
    npm run setup

# Build the minified bundle and copy manifest.json into dst/
build:
    npm run build

# Rebuild dst/main.js on file change during development
dev:
    cp manifest.json dst/
    npm run dev

# Run the node:test suite against src/
test:
    npm test

# Syntax-check all src modules
check:
    #!/usr/bin/env bash
    set -euo pipefail
    for file in src/*.js; do
        node --check "$file"
    done
    echo "All src modules pass node --check"
