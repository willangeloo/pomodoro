# Releasing a version

1. Set the version in `package.json` and `src-tauri/Cargo.toml` (and their lock files) and add a part `## X.Y.Z` at the top of `CHANGELOG.md`: its text is what the app shows as "what is new". Merge to `main`.
2. Create the release on GitHub with the tag `vX.Y.Z` on `main` and the title `Pomodoro vX.Y.Z (beta)`. Do not tick "pre-release": the app and the installation guide look at the latest release.
3. After 15 to 25 minutes the installers are under **Assets**.
4. GitHub then waits for you: open the run under **Actions → Release**, click **Review deployments**, tick `release` and click **Approve and deploy**. This signs the installer.
5. A minute later `latest.json` is under **Assets** too. From now on the app finds the new version.

Until step 5, "Check for updates" says "Could not check", because the latest release has no update information yet. The installer itself can be downloaded all the time.

## If step 4 or 5 fails

The release has its installers, but no `latest.json`, so nobody gets a wrong update. Open the failed job; its last lines say what is wrong. Correct it, then choose **Re-run failed jobs**.

| Message | What to do |
|---|---|
| `plugins.updater.pubkey … is empty` | Put the public key into `src-tauri/tauri.conf.json`, see below |
| `The secret TAURI_SIGNING_PRIVATE_KEY is missing` | Add the secrets to the environment `release`, see below |
| `signed with another key` | The public key in the app and the secret on GitHub do not belong together |
| `CHANGELOG.md has no part for version` | Add it, and release a new version |

## Update key

The app installs only what was signed with the owner's private key. It is made once, on the owner's own computer.

**Never put the private key or its password into the repository, an issue or a chat.** If it is lost, installed apps can no longer update themselves and everybody has to install by hand once.

1. Install [Node.js](https://nodejs.org), open PowerShell and run this. It asks for a password: choose a new, long one.

   ```bash
   npx @tauri-apps/cli@2.13.1 signer generate -w "$HOME/pomodoro-update.key"
   ```

2. There are now two files in your user folder: `pomodoro-update.key` (private) and `pomodoro-update.key.pub` (public). Keep a copy of the private one and the password in a safe place, such as a password manager.
3. On GitHub, open **Settings → Environments → New environment** and name it `release`.
   - Tick **Required reviewers**, add yourself and save. Leave "Prevent self-review" off.
   - Under **Deployment branches and tags** choose **Selected branches and tags** and add a rule for the **tag** `v*`.
   - Under **Environment secrets** add `TAURI_SIGNING_PRIVATE_KEY` (the whole text of `pomodoro-update.key`) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
4. The text of `pomodoro-update.key.pub` goes into `src-tauri/tauri.conf.json` as `plugins.updater.pubkey`. It is public and may be shared.
