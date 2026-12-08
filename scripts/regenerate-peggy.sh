#!/bin/bash
# Regenerate the peggy parser from the grammar.
# This script requires peggy to be installed (not in devDependencies).

set -e

PEGGY_CMD="npx peggy"

if ! command -v npx &> /dev/null; then
    echo "Error: npx not found. Please install Node.js."
    exit 1
fi

echo "Regenerating Narsese parser with Peggy..."
$PEGGY_CMD -o packages/terms/src/peggy-generated.cjs packages/terms/src/narsese.peggy
echo "Done. Generated packages/terms/src/peggy-generated.cjs"