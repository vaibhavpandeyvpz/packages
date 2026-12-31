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

## AppImages

Download [APK Studio for x64](https://github.com/vaibhavpandeyvpz/apkstudio/releases/latest) or [Hooman for x64 or ARM64](https://github.com/vaibhavpandeyvpz/hooman/releases/latest). Choose the AppImage for your CPU, mark it executable and open it. See the [APK Studio setup guide](https://vaibhavpandey.com/apkstudio/install.html) to configure Android tools.

## Maintainers

The Debian build script verifies the upstream binaries, extracts APK Studio into its own directory and keeps the Hooman Debian files unchanged. Run `bash debian/build.sh INPUT OUTPUT` in a clean amd64 Linux environment with dpkg-dev and gzip. Place the release files and APK Studio's license as `apkstudio-LICENSE` in INPUT. Sign the generated Release file before publishing the index. Keep signing credentials outside this repository.
