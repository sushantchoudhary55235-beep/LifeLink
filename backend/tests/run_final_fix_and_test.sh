#!/bin/sh
set -eu
REPO_ROOT="$(pwd)"
BACKEND_DIR="${REPO_ROOT}/backend"
"${BACKEND_DIR}/.venv/Scripts/python.exe" "${BACKEND_DIR}/tests/stabilize_and_patch.py"
"${BACKEND_DIR}/.venv/Scripts/python.exe" -c "import ast; ast.parse(open('${BACKEND_DIR}/tests/test_models.py', 'r', encoding='utf-8').read())"
echo "AST OK"
rm -f "${BACKEND_DIR}/tests/stabilize_and_patch.py" "${BACKEND_DIR}/tests/diagnostics.py" "${BACKEND_DIR}/tests/apply_final_fix.py" "${BACKEND_DIR}/tests/once_over_fix_no_reject.py" "${BACKEND_DIR}/tests/once_over_fix.py" "${BACKEND_DIR}/tests/patch_jsonb_inline_comments.py" "${BACKEND_DIR}/tests/one_shot.py" "${BACKEND_DIR}/tests/fix_hospital_raw_sql.py" "${BACKEND_DIR}/tests/run_final_fix_and_test.sh"
echo "clean"
