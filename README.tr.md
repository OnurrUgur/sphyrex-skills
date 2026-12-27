# Sphyrex Skills

[English](README.md)

[Sphyrex](https://www.youtube.com/@sphyrex) kanalının açık kaynak skill'leri tek yerde. Claude Code, OpenAI Codex CLI ve Google Antigravity ile çalışır.

## Skill'ler

| Skill | Ne yapar | Gerekenler |
|---|---|---|
| [**sphyrex-video-skill**](skills/sphyrex-video-skill/README.tr.md) | Kendi ses kaydından bitmiş Shorts, Reels ya da YouTube videosu çıkarır | Node 20+, Python 3, ffmpeg, whisper.cpp |
| [**sphyrex-vox-skill**](skills/sphyrex-vox-skill/README.tr.md) | Bir konudan ya da metinden Vox tarzı kâğıt kolajlı, haritalı mini belgesel yapar ([rehber](https://xsphyrex.com/tr/rehberler/vox-belgesel-skill)) | Python 3.9+, ffmpeg |

| sphyrex-video-skill | sphyrex-vox-skill |
|---|---|
| <img src="skills/sphyrex-video-skill/assets/demo-preview.gif" alt="Video skill demosu" height="320"> | <img src="skills/sphyrex-vox-skill/assets/demo-preview.gif" alt="Vox skill demosu" height="320"> |

## Kurulum

Önce listeye bak, sonra istediğini kur:

```bash
npx skills add OnurrUgur/sphyrex-skills --list
npx skills add OnurrUgur/sphyrex-skills --skill sphyrex-video-skill
```

İstersen [`skills/`](skills) içinden istediğin klasörü ajanının skill klasörüne kopyala: `~/.claude/skills/` (Claude Code), `~/.codex/skills/` (Codex) ya da `~/.agents/skills/` (Antigravity). Kurulumun kalanı her skill'in kendi README'sinde.

## Demolar

Videolarda yaptığımız, skill olmayan projeler. Bunları kendin çalıştırırsın, ajana kurulmaz.

| Demo | Nedir |
|---|---|
| [**oto-yikama-canli**](demos/oto-yikama-canli) | İzleyicinin yorum, beğeni ve hediyeyle oynadığı canlı yayın oto yıkama oyunu |

## Klasör düzeni

```
skills/<skill-adi>/   her skill'e bir klasör, içinde kendi SKILL.md dosyası
demos/<demo-adi>/     videolardaki tam projeler
```

## Lisans

Kod MIT lisanslıdır, olduğu gibi ve garantisiz sunulur. Sphyrex adı ve maskotu, demo görselleri, yazı tipleri ve harita verisinin koşulları ayrıdır; her klasörün LICENSE dosyasına bak. Video skill'i [Remotion](https://www.remotion.dev/license) kullanır; üç kişiden büyük şirketlerin ücretli lisans alması gerekir.
