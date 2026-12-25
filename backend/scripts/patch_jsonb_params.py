#!/usr/bin/env python
from __future__ import annotations

import ast
import re
import sys
from pathlib import Path

path = str(Path(__file__).resolve().parent.parent / "tests" / "test_models.py")
with open(path, "r", encoding="utf-8") as f:
    source = f.read()

lines = source.splitlines(keepends=True)

fixed_lines: list[str] = []
i = 0
while i < len(lines):
    line = lines[i]
    # Line still contains a bare `'{}'::jsonb,` token whose following comment
    # effectively swallowed the next argument. Restore the comma so the argument
    # list is valid Python again. The comment fragment stays on the same line as
    # an inline comment, which is legal Python.
    m = re.match(r"^(\s*'{}'::jsonb,)\s*(.*)$", line)
    if m and i > 0:
        prev_line = fixed_lines[-1]
        if not prev_line.rstrip("\r\n").endswith(","):
            fixed_lines[-1] = prev_line.rstrip("\r\n") + ",\n"
        if m.group(2):  # keep trailing prose comment
            fixed_lines.append(m.group(1).rstrip(" ,") + ",  # " + m.group(2).lstrip() + "\n")
        else:
            fixed_lines[-1] = fixed_lines[-1].rstrip("\r\n") + ",\n"
        i += 1
        continue
    fixed_lines.append(line)
    i += 1

fixed_source = "".join(fixed_lines)

try:
    ast.parse(fixed_source)
    ok = True
except SyntaxError as e:
    print(f"AST still invalid at line {e.lineno}: {e.text}", file=sys.stderr)
    ok = False

if ok:
    with open(path, "w", encoding="utf-8") as f:
        f.write(fixed_source)
    print("Patched JSONB comment lines in test_models.py.", file=sys.stderr)
    print("OK")
    sys.exit(0)
else:
    sys.exit(1)
