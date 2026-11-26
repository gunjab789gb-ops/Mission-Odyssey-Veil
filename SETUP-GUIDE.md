# Setup guide — use this folder with Visual Studio Code and Claude Code

## What to copy

Copy the **entire `mission-odyssey-docs` folder** into the root of your project. Do not copy only selected Markdown files: the folder includes the project instructions, story and interaction specifications, setup notes, reference archive, and `Odyssey-Veil-Flight.html` prototype.

Recommended final layout:

```text
your-project/
├── CLAUDE.md
├── README.md
├── SETUP-GUIDE.md
├── Odyssey-Veil-Flight.html
├── docs/
├── references/
└── (your existing application files, if any)
```

If the destination project already has a `CLAUDE.md`, do not overwrite it blindly. Merge its useful instructions with this folder's `CLAUDE.md`, keeping one project-root `CLAUDE.md` as the main Claude Code guide. Merge or retain any existing app files; this document set is a brief/reference package, not a generated production app.

## Steps

1. In File Explorer, locate the `mission-odyssey-docs` folder delivered with this response.
2. Copy the whole folder into the root of the existing project you want Claude to work on. If starting fresh, create a project folder first and put the contents of this folder at its root.
3. Open that project root in Visual Studio Code.
4. Confirm `CLAUDE.md`, `Odyssey-Veil-Flight.html`, `docs/`, and `references/` are visible at the project root.
5. Open Claude Code in that same project. Ask it to read `CLAUDE.md` and `SETUP-GUIDE.md` first, then inspect the current files and report the detected framework/package manager before making changes.
6. For a new project, ask Claude to scaffold only after it has proposed the stack and you have reviewed it. The recommended stack is in `docs/tech-stack.md`; it is conditional on repository inspection and should not be installed blindly.
7. Implement in increments: title/approach and Explore Story; story/name and crossing; galaxy destinations; solar system and landing; robot exploration; sound and polish.

## First prompt for Claude Code

```text
Read CLAUDE.md and SETUP-GUIDE.md, then read all linked project documents. Inspect the existing repository and Odyssey-Veil-Flight.html. Do not edit or install packages yet. Summarize the current app stack, identify what can be preserved from the prototype, list any conflicts with the brief, and propose the smallest first implementation step.
```

After you review Claude's report, ask it to implement the first approved increment. Keep `CLAUDE.md` at the root of the project so Claude Code can automatically use it as project guidance.

## What is and is not included

Included: the full supplied flight HTML, project/story/interaction/visual/audio/stack guidance, Figma observations recorded from the shared file, and VGPU reference notes and links.

Not included: private Figma source files or their downloadable assets, VGPU example source code, production graphics/audio, real destination data, robot records, or a finished application. Links are recorded for reference; Claude should inspect current integration requirements before using any third-party source. The image mood reference is described in `docs/visual-direction.md`; include the original image in your app separately if you have rights and want it available to the implementation.
