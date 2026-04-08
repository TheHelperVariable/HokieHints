"""Output filter: detects compilable code patterns in LLM responses.

If detected, the response is rejected and the LLM is re-prompted with a stricter system message.
This is a safety net — the system prompts do the heavy lifting.
"""

import re

# Patterns that suggest compilable code (Python-focused for MVP)
_PATTERNS = [
    # import statements
    r"^import\s+\w+",
    r"^from\s+\w+\s+import\s+",
    # function/class definitions with bodies
    r"^def\s+\w+\s*\(.*\)\s*:",
    r"^class\s+\w+.*:",
    # assignment with common patterns
    r"^\w+\s*=\s*.+\(.+\)",
    # control flow that looks like real code (indented bodies)
    r"^(if|for|while)\s+.+:\s*\n\s{4,}\w",
    # print/return with valid syntax
    r"^    return\s+.+",
    # list/dict comprehensions
    r"\[.+\s+for\s+\w+\s+in\s+.+\]",
]

_COMPILED = [re.compile(p, re.MULTILINE) for p in _PATTERNS]

# Code fence pattern — check contents of fenced blocks
_FENCE_RE = re.compile(r"```(?:python|py|java|javascript|js|c|cpp)?\n(.*?)```", re.DOTALL)


def contains_compilable_code(text: str) -> bool:
    """Return True if the text likely contains compilable code."""
    # Check inside code fences first (most common)
    for fence_match in _FENCE_RE.finditer(text):
        block = fence_match.group(1).strip()
        # If the fenced block has 3+ lines that look like real code, flag it
        code_lines = [
            line
            for line in block.split("\n")
            if line.strip() and not line.strip().startswith(("#", "//", "/*", "..."))
        ]
        if len(code_lines) >= 3:
            # Check if lines look like real code vs pseudocode
            real_code_count = sum(
                1 for line in code_lines if any(p.search(line) for p in _COMPILED)
            )
            if real_code_count >= 2:
                return True

    # Also check outside fences
    for pattern in _COMPILED:
        matches = pattern.findall(text)
        if len(matches) >= 2:
            return True

    return False
