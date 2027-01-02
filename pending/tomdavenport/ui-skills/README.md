# Native UI for Pi Roam

This is a skill, not a plugin. It helps Pi choose its own controls, give an interaction some character and test how it feels on a phone and a desktop. It doesn’t change existing apps or install anything on its own.

## Add it to your Pi

Unzip the archive. On the machine your agent works on, put the whole `ui-skills` folder in `~/.config/pi/skills/`. For just one project, put it under `.pi/skills/` in that project’s working folder instead. Choose one location. Keep `references` next to `SKILL.md`. If there is already a skill called `ui-skills`, compare the two first; don’t overwrite it.

Open a session there. Type **@** and select **ui-skills** from the skill list. If it’s missing, check the folder, the machine the session uses and the Home folder skills or Project skills switch in Settings → Skills. The skill is available for Pi to pick when you ask for UI work. Mentioning it explicitly is the reliable way to use it.

## Try it

After selecting the skill, ask:

> I want a tiny Pi Roam app for keeping game ideas. Tap an idea to see the sketch behind it. Make that feel satisfying, keep my place when I go Back, and make it work with one thumb. Tell me which native components you’d use first. Don’t change anything yet.

For a build, ask Pi to show the result in an isolated test Pi, try the actual controls, and tell you what it couldn’t check. This skill provides guidance, not extra permissions, browser tools or a guarantee of a good design.

To remove it, move only the `ui-skills` folder you added out of the skills directory. Reference versions: Pi Roam 1.12.0 and Elanor React 0.3.3.