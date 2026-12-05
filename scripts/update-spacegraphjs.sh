#!/usr/bin/env bash
# Update SpaceGraphJS to latest main branch commit

set -euo pipefail

echo "Fetching latest SpaceGraphJS commit..."
SHA=$(git ls-remote https://github.com/autonull/spacegraphjs.git main | cut -f1)

if [ -z "$SHA" ]; then
  echo "Error: Could not fetch latest commit"
  exit 1
fi

echo "Latest commit: $SHA"

# Update pnpm-workspace.yaml
sed -i "s|github:autonull/spacegraphjs#.*|github:autonull/spacegraphjs#$SHA|" pnpm-workspace.yaml

echo "Updated pnpm-workspace.yaml with SHA: $SHA"

# Install and verify
pnpm install --filter @senars/ui-components --filter @senars/ui

echo "Running typecheck..."
pnpm typecheck:ui

echo "Running tests..."
pnpm test:ui

echo "SpaceGraphJS updated successfully to $SHA"