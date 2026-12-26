# Releasing a version

Before the first release with updates, make the update key once: see "Update key" at the end.

1. Let the coding agent do this step, or do it by hand: set the version of `pomodoro` in `package.json`, `package-lock.json` (two places at the top), `src-tauri/Cargo.toml` and `src-tauri/Cargo.lock`, and add a part `## X.Y.Z` at the top of `CHANGELOG.md`: its text is what the app shows as "what is new". Merge to `main`.
2. Create the release on GitHub with the tag `vX.Y.Z` on `main` and the title `Pomodoro vX.Y.Z (beta)`. Do not tick "pre-release": the app and the installation guide look at the latest release.
3. After 15 to 25 minutes the installers are under **Assets**.
4. GitHub then waits for you: open the run under **Actions → Release**, click **Review deployments**, tick `release` and click **Approve and deploy**. This signs the installer.
5. A minute later `latest.json` is under **Assets** too. From now on the app finds the new version.

Until step 5, "Check for updates" says "Could not check", because the latest release has no update information yet. The installer can already be downloaded by hand.

## If something fails

Open the failed run under **Actions → Release**; the last lines of the failed job say what is wrong. An app never gets a wrong update: without `latest.json` it says "Could not check".

| Message | What to do |
|---|---|
| `plugins.updater.pubkey … is empty` | Nothing was built. Put the public key into `src-tauri/tauri.conf.json` on `main` (see "Update key"). Then delete the release **and** its tag, and create them again |
| `The secret TAURI_SIGNING_PRIVATE_KEY is missing` | Add the secrets to the environment `release`, then **Re-run failed jobs** |
| An error about the password or the key in the job `sign` | Correct the secrets, then **Re-run failed jobs** |
| `signed with another key` | If the secret on GitHub is the wrong one: correct it, then open the job `sign` in the run and re-run that job (not only the failed one). If the public key in the app is the wrong one: correct it and release a new version |
| `CHANGELOG.md has no part for version` | Add it, and release a new version |
| Anything else, such as a lost connection | **Re-run failed jobs** |

"Re-run all jobs" builds a new installer, so it needs your **Approve** again. Until then the app says "Could not check".

## Update key

The app installs only what was signed with the owner's private key. It is made once, on the owner's own computer.

**Never put the private key or its password into the repository, an issue or a chat.** If it is lost, installed apps can no longer update themselves and everybody has to install by hand once.

1. Install [Node.js](https://nodejs.org), then open a new PowerShell window and run this. If it asks "Ok to proceed?", press **y** and Enter. It asks for a password twice: choose a new, long one. Nothing appears while you type it.

   ```bash
   npx.cmd "@tauri-apps/cli@2.13.1" signer generate -w "$HOME/pomodoro-update.key"
   ```

2. There are now two files in your user folder: `pomodoro-update.key` (private) and `pomodoro-update.key.pub` (public). Keep a copy of the private one and the password in a safe place, such as a password manager.
3. On GitHub, open this repository, then **Settings → Environments → New environment** and name it `release`.
   - Tick **Required reviewers**, add yourself and save. Leave "Prevent self-review" off.
   - Under **Deployment branches and tags** choose **Selected branches and tags** and add a rule for the **tag** `v*`.
   - Under **Environment secrets** add `TAURI_SIGNING_PRIVATE_KEY` (the whole text of `pomodoro-update.key`) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
4. The text of `pomodoro-update.key.pub` goes into `src-tauri/tauri.conf.json` as `plugins.updater.pubkey`. It is public and may be shared: send it to the coding agent, which puts it there. By hand: open the file on GitHub on the branch `main`, click the pencil, paste the one long line between the quotes after `"pubkey":`, and click **Commit changes**.
