# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

NovaHack (a working title) is Jason DeCamp's original browser roguelike: ASCII glyphs placed in a 3D world, with typography that carries game state. It is inspired by the classic terminal roguelikes but is not a port or recreation of any of them; all content is original. The design, every settled decision, the open questions, and phase status live in [`docs/PLAN.md`](docs/PLAN.md); read it before starting work, and update it when a decision changes. Uncommitted ideas live in [`docs/IDEAS.md`](docs/IDEAS.md).

There is no code yet. When phase 1 scaffolds the project, add the commands, directory structure, and code style here, ported from react-pong so conventions stay consistent across Jason's projects.

## Architecture rules

These are settled and apply from the first line of code:

- **The engine is headless.** No rendering, DOM, `window`, or timers. Commands in; state and events out.
- **The engine is deterministic.** It takes its random source as an input. The same seed and commands always produce the same game. Never call `Math.random()` or read the clock in the engine.
- **Renderers are views.** They read engine state and events and never change them.

## Git

- **Never commit or push without Jason's explicit approval.**
- Commit email for this repo is `jason@fourfightingfoxes.com` (repo-local git config).
- Work happens on feature branches and lands through GitHub pull requests.
- Explain and confirm before any destructive git operation.
