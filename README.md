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

## Windows x64

Add the publisher's [Scoop](https://scoop.sh/) bucket once, then choose either app.

```powershell
scoop bucket add vpz https://github.com/vaibhavpandeyvpz/packages
scoop install vpz/apkstudio
scoop install vpz/hooman
```

Open either app from the Start menu. APK Studio also provides `ApkStudio-cli --help`. Run `scoop update` before upgrading an app with `scoop update apkstudio` or `scoop update hooman`.

## Arch Linux

Download the newest package for your CPU from the [APK Studio releases](https://github.com/vaibhavpandeyvpz/packages/releases?q=arch-apkstudio) or [Hooman releases](https://github.com/vaibhavpandeyvpz/packages/releases?q=arch-hooman). APK Studio supports x86_64. Hooman supports x86_64 and aarch64. Check the SHA-256 against the release digest. In a directory containing only the downloaded file, run the matching command.

```sh
sudo pacman -U ./apkstudio-bin-*-x86_64.pkg.tar.zst
sudo pacman -U ./hooman-desktop-bin-*-$(uname -m).pkg.tar.zst
```

To build locally, review the [PKGBUILDs](aur), then run `makepkg -si` in the directory for your app. Hooman also has an aarch64 recipe.

## Chocolatey

Download the [Windows packages](https://github.com/vaibhavpandeyvpz/packages/releases/tag/desktop-7.0.1-1.79.0) into a new folder, then run one of these commands from that folder in an elevated PowerShell session.

```powershell
choco install apkstudio --version=7.0.1 --source "$PWD"
choco install hooman --version=1.79.0 --source "$PWD"
```

Chocolatey retrieves and verifies the upstream release during installation. The Hooman installer targets the current user's profile.

## AppImages

Download [APK Studio for x64](https://github.com/vaibhavpandeyvpz/apkstudio/releases/latest) or [Hooman for x64 or ARM64](https://github.com/vaibhavpandeyvpz/hooman/releases/latest). Choose the AppImage for your CPU, mark it executable and open it. See the [APK Studio setup guide](https://vaibhavpandey.com/apkstudio/install.html) to configure Android tools.

## Maintainers

### Desktop release coordinator

The [Release coordinator](https://github.com/vaibhavpandeyvpz/packages/actions/workflows/releases.yml) checks the latest stable GitHub releases of APK Studio and Hooman hourly, at minute 17 UTC. It skips drafts and prereleases and expects a complete set of Windows and macOS assets for a `vMAJOR.MINOR.PATCH` tag. If several releases land between checks, the newest stable release wins.

| Channel | When a version changes |
| --- | --- |
| Homebrew | Install the generated cask on Apple silicon and, for Hooman, Intel. Check the app version before updating [homebrew-tap](https://github.com/vaibhavpandeyvpz/homebrew-tap). |
| Scoop | Install and uninstall the candidate manifest in a clean Windows job before updating this bucket. |
| Chocolatey | Pack, install and remove the package, then update the recipe and submit from a clean runner. Check the exact version before every push and wait for approval of the previous recipe. |
| WinGet | Wait for the initial submissions to merge. Validate one manifest set per app and verify the installer hash before opening a PR from the publisher's fork. Review pending and closed submissions before retrying. |

Use **Run workflow** on `main` with publishing unchecked to test the current releases, including packages that are already current. Download the `candidates` artifact to inspect generated files. Select an app and channel to retry just that combination. Check **Publish changes after validation** to apply pending changes. Scheduled runs apply changes automatically. A successful submission can still be awaiting store moderation.

Every selected check must pass before publication. The publisher regenerates the plan and compares it with the tested plan. A changed release, same-version checksum change, downgrade or concurrent edit stops the affected run. Inspect the job summary and rerun after resolving the conflict. If several channels are selected and one is unavailable, use a targeted run for the others.

The repository token writes the bucket and Chocolatey recipes. Keep `CHOCOLATEY_API_KEY` and `DISTRIBUTION_TOKEN` in Actions secrets. The latter needs public repository access to update the tap, write branches in the WinGet fork and submit upstream PRs. Rotate before expiry. Manual runs check the GitHub identity and repository access and check that the Chocolatey secret is present. Installer tests run separately without publishing secrets.

To preview locally with Node 24.2 or newer, run these commands from the repository root. Generated files go into the ignored `candidate/` directory. Use a clean checkout when comparing different selections.

```sh
node --test release/*.test.mjs
node release/coordinator.mjs preview
APP=hooman CHANNEL=winget node release/coordinator.mjs preview
```

### Linux release coordinator

The [Linux workflow](https://github.com/vaibhavpandeyvpz/packages/actions/workflows/linux.yml) checks each app’s latest stable GitHub release hourly at minute 43 UTC. Each app and channel runs independently. If multiple releases land between checks, the newest wins. A manual run defaults to a preview, which rebuilds current packages, verifies signatures and checks Snap Store access. Only a scheduled run or a manual run with **Publish validated updates** selected can publish. Choose one app and one channel to retry a failed update.

| Channel | How updates work |
| --- | --- |
| APT | Verify the pinned public key and signed index. Repackage the official APK Studio AppImage for amd64 and preserve both upstream Hooman Debian files. Upload new packages first, retain previous versions and publish the signed index last. |
| Arch | Update the PKGBUILD checksums and regenerate .SRCINFO with makepkg. Check the package contents, commit updated recipes and attach binaries to one GitHub release per app and version. AUR submission is separate. |
| Ubuntu PPA | Test the source package offline on Ubuntu 26.04 amd64, sign it and upload it to [APK Studio](https://launchpad.net/~vaibhavpandeyvpz/+archive/ubuntu/apkstudio) or [Hooman](https://launchpad.net/~vaibhavpandeyvpz/+archive/ubuntu/hooman). Check Launchpad for acceptance, build status and binary publication. |
| Snap | Build classic snaps from verified Debian packages. After Canonical grants classic confinement for an app, add its name to the comma-separated repository variable SNAP_CLASSIC_APPROVED. The publisher reuses the highest matching revision per architecture or uploads a new one to latest/stable. |

APK Studio builds against its tagged QHexView submodule. Hooman compiles the desktop main process and renderer from tagged source. The source archive includes locked build dependencies and the publisher’s Electron, Node, native modules and agent runtime for offline builds. Use the signed APT repository for Hooman on ARM64.

Build jobs have read-only access and no publishing keys. The main-only linux-publishing environment supplies APT_SIGNING_KEY and PPA_SIGNING_KEY with their respective passphrases in APT_SIGNING_PASSWORD and PPA_SIGNING_PASSWORD. These keys use the original PowerShell input format. Check the signing wrapper when rotating them. Refresh SNAPCRAFT_STORE_CREDENTIALS with a Snapcraft export scoped to the two apps before expiry. Run a manual preview after changing credentials.

If a job stops, inspect the individual job log and the destination before retrying. For APT, the workflow keeps a checksum-addressed copy of the previous index and never overwrites versioned Debian packages. For Launchpad, a published source prevents duplicate submissions. A rejected build may require a packaging revision or a rebuild on Launchpad.
