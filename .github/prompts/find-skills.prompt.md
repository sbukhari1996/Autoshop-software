---
description: Find a skill or template for a task. In this repo, searches the .github/prompts folder and offers the closest match.
---

# Find Skills

Help the user find a reusable skill or prompt for their task.

## Steps

1. **Understand the need.** Name the domain (React, testing, deployment, design, docs, review) and the specific task.
2. **Search this repo first.** Look in `.github/prompts/` and `.github/copilot-instructions.md` for a matching prompt or rule. List what matches, with its slash command name.
3. **If nothing matches,** say so. Offer to do the task directly, or to write a new prompt file in `.github/prompts/`.
4. **Do not recommend outside skills as verified.** Installing skills from the internet (for example `npx skills find`) is outside this repo. If the user asks for that, say you can't verify its quality from here, and suggest they check install counts and the source owner first.

## Reply format

```
Found: /<command> - <what it does>
Use it by typing: /<command> <your request>
```

If nothing matches:

```
No saved skill matches "<query>".
I can do it directly, or write a new prompt file for it.
```
