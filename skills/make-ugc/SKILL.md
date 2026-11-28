---
name: make-ugc
description: Autonomous AI UGC Video Generator recreating Higgsfield using Treg, Seedance 2.5, and voice synthesis.
---

# make-ugc: Autonomous AI UGC Video Skill

Recreates the closed-source Higgsfield video ad pipeline using open agent tools and `treg`.

## Workflow
1. **Hook & Concept Research**:
   - Analyze winning short-form TikTok/Reels structures (Problem-Agitate-Solve, "Stop scrolling", Secret Hack, Reaction).
2. **Character & Avatar Consistency**:
   - Create consistent presenter personas with locked face seeds, wardrobe, lighting, and camera focal lengths.
3. **Voiceover & Speech Synthesis**:
   - Generate realistic voiceover with emotional inflection using Fish Audio or ElevenLabs.
4. **Talking-Head & B-Roll Generation**:
   - Route video generation prompts through Treg to models like Seedance 2.5, Wan 2.1, or Veo.
5. **Assembly & Captioning**:
   - Stitch audio, video, dynamic captions, and background music into ready-to-publish 9:16 vertical videos.

## Triggering the Pipeline
Execute via CLI:
```bash
npm run generate -- --product "Smart Productivity Notion System" --style "relatable_creator" --target "Gen Z freelancers"
```
Or start the web workspace:
```bash
npm run ui
```
