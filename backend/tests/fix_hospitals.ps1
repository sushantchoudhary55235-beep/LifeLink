# Fix the hospital INSERT blocks in tests/test_models.py
# Author: Buffy
# Date: 2025-02-15
# Notes: This script fixes asyncpg typing issues for bed_groups
# It reads the file, applies the fixes, and validates the result.
# It does not change other files or configurations.

# Load the test file
$testPath = "backend/tests/test_models.py"
$content = Get-Content -Path $testPath -Raw

# Apply the first fix for the Match Hospital INSERT block
$content = $content -replace '(?<=VALUES\s*\($1, \$2, \$3, \$4::jsonb, \$5, \$6,\s*\n\s*\$7, \$8, \$9, \$10, \$11::jsonb, \$12\)",\s*\n\s*hosp_id,\s*\n\s*"Match Hospital",\s*\n\s*"123 Match St",\s*\n\s*\{"type": "Point", "coordinates": \[-74\.0, 40\.7\]\},\s*\n\s*\[\],\s*#\s*capabilities is a PostgreSQL ARRAY\(TEXT\) mapped as Mapped\[list\[str\]\]\s*\n\s*\[\],\s*#\s*services is a PostgreSQL ARRAY\(TEXT\) mapped as Mapped\[list\[str\]\]\s*\n\s*10,\s*#\s*ed_beds is NOT NULL integer\s*\n\s*10,\s*#\s*icu_beds is NOT NULL integer\s*\n\s*0,\s*#\s*occupied_beds is NOT NULL integer\s*\n\s*\{\},\s*#\s*bed_groups is JSONB; asyncpg maps \{\} to an empty JSON object\s*\n\s*1,\s*#\s*trauma_level is NOT NULL integer)', "'{}'::jsonb,  # bed_groups is JSONB mapped as Mapped[list[dict[str, Any]]]"

# Apply the second fix for the Concurrent Hospital INSERT block
$content = $content -replace '(?<=VALUES\s*\($1, \$2, \$3, \$4::jsonb, \$5, \$6,\s*\n\s*\$7, \$8, \$9, \$10, \$11::jsonb, \$12\)",\s*\n\s*hosp_id,\s*\n\s*"Concurrent Hospital",\s*\n\s*"123 Conc St",\s*\n\s*\{"type": "Point", "coordinates": \[-74\.0, 40\.7\]\},\s*\n\s*\[\],\s*#\s*capabilities is a PostgreSQL ARRAY\(TEXT\) mapped as Mapped\[list\[str\]\]\s*\n\s*\[\],\s*#\s*services is a PostgreSQL ARRAY\(TEXT\) mapped as Mapped\[list\[str\]\]\s*\n\s*10,\s*#\s*bed_count is NOT NULL integer\s*\n\s*10,\s*#\s*ed_beds is NOT NULL integer\s*\n\s*10,\s*#\s*icu_beds is NOT NULL integer\s*\n\s*0,\s*#\s*occupied_beds is NOT NULL integer\s*\n\s*\{\},\s*#\s*bed_groups is JSONB; asyncpg maps \{\} to an empty JSON object\s*\n\s*1,\s*#\s*trauma_level is NOT NULL integer)', "'{}'::jsonb,  # bed_groups is JSONB mapped as Mapped[list[dict[str, Any]]]"

# Validate the changes
if (python -c "import ast; ast.parse(open('backend/tests/test_models.py', 'rb').read())" 2>$null) {
    Write-Host "AST OK"
} else {
    Write-Host "AST validation failed"
    exit 1
}

# Save the changes
Set-Content -Path $testPath -Value $content -Encoding UTF8

Write-Host "Patched test_models.py"
