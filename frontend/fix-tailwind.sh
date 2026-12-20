#!/bin/bash
# Fix Tailwind config location if a user accidentally edits the wrong file
# This script does nothing destructive — it prints the current config path only.
echo "Tailwind config: $(pwd)/tailwind.config.js"
