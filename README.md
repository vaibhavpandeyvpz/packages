# APK Studio and Hooman packages

Install [APK Studio](https://vaibhavpandey.com/apkstudio/) or [Hooman Desktop](https://vaibhavpandey.com/hooman/) from the publisher's packages.

## Debian and Ubuntu

APK Studio is available for amd64. Hooman Desktop supports amd64 and arm64. Use a recent Debian or Ubuntu release. The APT key is scoped to this repository.

```sh
base=https://github.com/vaibhavpandeyvpz/packages/releases/download/apt
curl -fL "$base/vaibhavpandey.gpg" -o vaibhavpandey.gpg
echo 'a266d564444e3f875f4defa54632d02b8096084b312ffafb15b484225f79d822  vaibhavpandey.gpg' | sha256sum -c - &&
  sudo install -Dm644 vaibhavpandey.gpg /etc/apt/keyrings/vaibhavpandey.gpg
echo "deb [signed-by=/etc/apt/keyrings/vaibhavpandey.gpg] $base ./" | sudo tee /etc/apt/sources.list.d/vaibhavpandey.list
sudo apt update
```

Install either application.

```sh
sudo apt install apkstudio
sudo apt install hooman-desktop
```

[Direct Debian downloads](https://github.com/vaibhavpandeyvpz/packages/releases/tag/apt) are also available. To remove a package, run `sudo apt remove` with its package name.

The APT signing key fingerprint is `AE7B 9C35 B237 FF47 8517 BA8B 0334 1937 4398 D7CC`.

## Ubuntu PPAs

The [APK Studio PPA](https://launchpad.net/~vaibhavpandeyvpz/+archive/ubuntu/apkstudio) and [Hooman PPA](https://launchpad.net/~vaibhavpandeyvpz/+archive/ubuntu/hooman) target Ubuntu 26.04 on amd64. Check that Launchpad has published the binary for your app before using its PPA. The signed APT repository above also supports Hooman on ARM64.

Add the PPA for the app you want, then install it.

```sh
sudo add-apt-repository ppa:vaibhavpandeyvpz/apkstudio
sudo apt install apkstudio
```

```sh
sudo add-apt-repository ppa:vaibhavpandeyvpz/hooman
sudo apt install hooman-desktop
```

## AppImages

Download [APK Studio for x64](https://github.com/vaibhavpandeyvpz/apkstudio/releases/latest) or [Hooman for x64 or ARM64](https://github.com/vaibhavpandeyvpz/hooman/releases/latest). Choose the AppImage for your CPU, mark it executable and open it. See the [APK Studio setup guide](https://vaibhavpandey.com/apkstudio/install.html) to configure Android tools.

## Homebrew

Use the [Homebrew tap](https://github.com/vaibhavpandeyvpz/homebrew-tap) on macOS. APK Studio supports Apple silicon. Hooman supports Apple silicon and Intel.

```sh
brew install --cask vaibhavpandeyvpz/tap/apk-studio
brew install --cask vaibhavpandeyvpz/tap/hooman
```

## Chocolatey

Check the moderation status of [APK Studio](https://community.chocolatey.org/packages/apkstudio) or [Hooman](https://community.chocolatey.org/packages/hooman). Once approved, install from an elevated PowerShell session.

```powershell
choco install apkstudio
choco install hooman
```

While packages are in review, download the [APK Studio package](https://github.com/vaibhavpandeyvpz/packages/releases/download/desktop-7.0.1-1.79.0/apkstudio.7.0.1.nupkg) or [Hooman package](https://github.com/vaibhavpandeyvpz/packages/releases/download/desktop-7.0.1-1.79.0/hooman.1.79.0.nupkg) into an empty folder. From that folder, add `--source "$PWD"` to the matching command.

## WinGet

Once Microsoft merges the [APK Studio submission](https://github.com/microsoft/winget-pkgs/pull/522854) or the [Hooman submission](https://github.com/microsoft/winget-pkgs/pull/522825) and the package appears in the catalog, run the matching command.

```powershell
winget install --exact --id VaibhavPandey.APKStudio
winget install --exact --id VaibhavPandey.Hooman
```

## Maintainers

### Desktop release coordinator

The [Release coordinator](https://github.com/vaibhavpandeyvpz/packages/actions/workflows/releases.yml) checks the latest stable GitHub releases of APK Studio and Hooman hourly, at minute 17 UTC. It skips drafts and prereleases and expects a complete set of Windows and macOS assets for a `vMAJOR.MINOR.PATCH` tag. If several releases land between checks, the newest stable release wins.

| Channel | When a version changes |
| --- | --- |
| Homebrew | Install the generated cask on Apple silicon and, for Hooman, Intel. Check the app version before updating [homebrew-tap](https://github.com/vaibhavpandeyvpz/homebrew-tap). |
| Chocolatey | Pack, install and remove the package, then update the recipe and submit from a clean runner. Check the exact version before every push and wait for approval of the previous recipe. |
| WinGet | Wait for the initial submissions to merge. Validate one manifest set per app and verify the installer hash before opening a PR from the publisher's fork. Review pending and closed submissions before retrying. |

Use **Run workflow** on `main` with publishing unchecked to test the current releases, including packages that are already current. Download the `candidates` artifact to inspect generated files. Select an app and channel to retry just that combination. Check **Publish changes after validation** to apply pending changes. Scheduled runs apply changes automatically. A successful submission can still be awaiting store moderation.

Every selected check must pass before publication. The publisher regenerates the plan and compares it with the tested plan. A changed release, same-version checksum change, downgrade or concurrent edit stops the affected run. Inspect the job summary and rerun after resolving the conflict. If several channels are selected and one is unavailable, use a targeted run for the others.

The repository token updates the Chocolatey recipes. Keep `CHOCOLATEY_API_KEY` and `DISTRIBUTION_TOKEN` in Actions secrets. The latter needs public repository access to update the tap, write branches in the WinGet fork and submit upstream PRs. Rotate before expiry. Manual runs check the GitHub identity and repository access and check that the Chocolatey secret is present. Installer tests run separately without publishing secrets.

To preview locally with Node 24.2 or newer, run these commands from the repository root. Generated files go into the ignored `candidate/` directory. Use a clean checkout when comparing different selections.

```sh
node --test release/*.test.mjs
node release/coordinator.mjs preview
APP=hooman CHANNEL=winget node release/coordinator.mjs preview
```

### Linux release coordinator

Each application publishes its own AppImages with the upstream GitHub release. The Linux coordinator consumes the APK Studio AppImage and Hooman Debian packages.

The [Linux workflow](https://github.com/vaibhavpandeyvpz/packages/actions/workflows/linux.yml) checks each app’s latest stable GitHub release hourly at minute 43 UTC. Each app and channel runs independently. If multiple releases land between checks, the newest wins. A manual run defaults to a preview, which rebuilds current packages, verifies signatures and simulates PPA uploads. Only a scheduled run or a manual run with **Publish validated updates** selected can publish. Choose one app and one channel to retry a failed update.

| Channel | How updates work |
| --- | --- |
| APT | Verify the pinned public key and signed index. Repackage the official APK Studio AppImage for amd64 and preserve both upstream Hooman Debian files. Upload new packages first, retain previous versions and publish the signed index last. |
| Ubuntu PPA | Test the source package offline on Ubuntu 26.04 amd64, sign it and upload it to [APK Studio](https://launchpad.net/~vaibhavpandeyvpz/+archive/ubuntu/apkstudio) or [Hooman](https://launchpad.net/~vaibhavpandeyvpz/+archive/ubuntu/hooman). Check Launchpad for acceptance, build status and binary publication. |

APK Studio builds against its tagged QHexView submodule. Hooman compiles the desktop main process and renderer from tagged source. The source archive includes locked build dependencies and the publisher’s Electron, Node, native modules and agent runtime for offline builds. Use the signed APT repository for Hooman on ARM64.

Build jobs have read-only access and no publishing keys. The main-only linux-publishing environment supplies APT_SIGNING_KEY and PPA_SIGNING_KEY with their respective passphrases in APT_SIGNING_PASSWORD and PPA_SIGNING_PASSWORD. These keys use the original PowerShell input format. Check the signing wrapper when rotating them. Run a manual preview after changing credentials.

If a job stops, inspect the individual job log and the destination before retrying. For APT, the workflow keeps a checksum-addressed copy of the previous index and never overwrites versioned Debian packages. For Launchpad, a published source prevents duplicate submissions. A rejected build may require a packaging revision or a rebuild on Launchpad.
