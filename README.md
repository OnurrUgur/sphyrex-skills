# Sphyrex Skills

[Türkçe](README.tr.md)

Open source skills from the [Sphyrex](https://www.youtube.com/@sphyrex) channel, in one place. They work with Claude Code, OpenAI Codex CLI and Google Antigravity.

## Skills

| Skill | What it does | Needs |
|---|---|---|
| [**sphyrex-video-skill**](skills/sphyrex-video-skill) | Turns your own voice recording into a finished Short, Reel or YouTube video | Node 20+, Python 3, ffmpeg, whisper.cpp |
| [**sphyrex-vox-skill**](skills/sphyrex-vox-skill) | Makes Vox-style paper-collage and map documentaries from a topic or script ([guide](https://xsphyrex.com/en/guides/vox-documentary-skill)) | Python 3.9+, ffmpeg |

| sphyrex-video-skill | sphyrex-vox-skill |
|---|---|
| <img src="skills/sphyrex-video-skill/assets/demo-preview.gif" alt="Video skill demo" height="320"> | <img src="skills/sphyrex-vox-skill/assets/demo-preview.gif" alt="Vox skill demo" height="320"> |

## Install

See what is available, then pick one:

```bash
npx skills add OnurrUgur/sphyrex-skills --list
npx skills add OnurrUgur/sphyrex-skills --skill sphyrex-video-skill
```

Or copy the folder you want from [`skills/`](skills) into your agent's skills folder: `~/.claude/skills/` (Claude Code), `~/.codex/skills/` (Codex) or `~/.agents/skills/` (Antigravity). Each skill's own README covers the rest of its setup.

## Demos

Projects from the videos that are not skills. You run these yourself; there is nothing to install into an agent.

| Demo | What it is |
|---|---|
| [**oto-yikama-canli**](demos/oto-yikama-canli) | A car wash game for interactive livestreams, played by viewer comments, likes and gifts |

## Layout

```
skills/<skill-name>/   one folder per skill, each with its own SKILL.md
demos/<demo-name>/     full projects from the videos
```

## Licence

The code is MIT and comes as is, without warranty. The Sphyrex name and mascot, demo artwork, fonts and map data have their own terms: see the LICENSE file in each folder. The video skill uses [Remotion](https://www.remotion.dev/license), which needs a paid licence for companies of more than three people.
