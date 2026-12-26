# Changelog

Versions below 1.0 are betas.

## 0.3.0 (beta)

On Windows:

- **Icon next to the clock:** Minimise hides the window there, and the timer goes on. A click opens it again.
- **Mini-player:** point at the icon to see the time and to pause, delay, take a quick break or leap.
- **Balloon:** shortly before a block ends, a small window slides up with the time left.
- **"Time's up" window** in place of the Windows notification, with Start next and Delay. It never takes the keyboard from your program.
- **Other apps get quieter** while the sound plays, and then go back to their own volume.
- **Update button:** Settings can look for a new version on GitHub, download it and install it. The app uses the internet only for that.

On every system:

- The sound repeats every 5 seconds until you react, for at most 2 minutes. You can turn this off in Settings.

Your presets, profiles, history and settings are kept.

## 0.2.0 (beta)

This is newer than 1.0.0, although the number is lower: the first version was released as 1.0.0 too early.

- **Presets** replace tasks: a name, a number of focus blocks and a timer profile. Click one to load it on the timer.
- **Timer profiles:** save different block lengths under a name.
- **Short start:** begin a run with a block as short as your short break, then go straight into focus.
- **Delay:** add 3 to 5 minutes to a block, also when its time is already up.
- **Quick break:** stop a focus block for 3 to 5 minutes and go on where you were.
- **Leap** replaces Skip and starts the next block at once.
- The counter shows the run and its blocks, for example "Run 2 · 1 / 4". Opening the app begins a new run.
- The timer, presets, history and settings each have their own page.

**Your data is converted.** Tasks, done or not, become presets, and the history is kept. A copy of the old file stays in the data folder as `data.v1-….json`. If you go back to 1.0.0, it cannot read the new data and starts empty. To have your old data again, close the app, move `data.json` out of the folder if there is one, and rename that copy to `data.json`.

## 1.0.0

First version.

- Timer with focus blocks, short breaks and long breaks; adjustable lengths; optional automatic start.
- Tasks with estimates, order, one active task and a Done list.
- Sound and notification at the end of each block; mute.
- History, totals for today and this week, chart of the last 7 days.
- Light and dark theme, or follow the system.
- Export to CSV and JSON; import of a JSON backup.
- Compact window that stays on top.
