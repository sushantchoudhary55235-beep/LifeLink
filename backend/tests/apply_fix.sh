#!/bin/sh
set -eu
REPO_ROOT="$(pwd)"
BACKEND_DIR="${REPO_ROOT}/backend"
"${BACKEND_DIR}/.venv/Scripts/python.exe" "${BACKEND_DIR}/tests/once_over_fix_no_reject.py"
"${BACKEND_DIR}/.venv/Scripts/python.exe" -c "import ast; ast.parse(open('${BACKEND_DIR}/tests/test_models.py', 'r', encoding='utf-8').read())"
echo "AST OK"
rm -f "${BACKEND_DIR}/tests/once_over_fix_no_reject.py" "${BACKEND_DIR}/tests/once_over_fix.py" "${BACKEND_DIR}/tests/patch_jsonb_inline_comments.py" "${BACKEND_DIR}/tests/one_shot.py" "${BACKEND_DIR}/tests/fix_hospital_raw_sql.py"
echo "clean"
