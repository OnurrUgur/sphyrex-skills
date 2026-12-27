# AGENTS.md

A collection of independent agent skills (`skills/`) and demo projects (`demos/`). Work inside one folder at a time and read its own `SKILL.md`, `AGENTS.md` or `README.md` first.

## Adding a skill

1. Create `skills/<skill-name>/SKILL.md`. The frontmatter `name` must equal the folder name; `description` says what it does and when to use it.
2. Keep the folder self-contained: people install it alone, so never point to files outside it.
3. Add a `README.md`, a `README.tr.md` and a `LICENSE` that lists any asset the MIT licence does not cover.
4. Add a row to the skills table in both root READMEs.
5. Check that it is found and installs: `npx skills add . --list`.

A project that is not a skill goes under `demos/<name>/`.

Never commit credentials, personal paths, voice recordings or rendered videos.
