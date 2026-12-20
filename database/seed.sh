#!/bin/bash
# Seed demo data into the LifeLink database.
# Usage: bash database/seed.sh

set -e

# Load environment if present
if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

echo "Seeding LifeLink demo data..."
cd database
python seeds/demo_data.py
