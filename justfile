# Build and install Pinniped desktop as an RPM or an Arch Linux package.

# Port for the Vite dev server; override with PINNIPED_DEV_PORT=<port> just dev-electron.
dev_port := env_var_or_default("PINNIPED_DEV_PORT", "5173")

# Packaged with nfpm (go install github.com/goreleaser/nfpm/v2/cmd/nfpm@latest), not
# electron-builder, whose fpm step needs Ruby and libcrypt.so.1.
# The format follows the distro; `just build archlinux` or `just build rpm` picks one.
build format=`scripts/fork/electron/linux-package.sh format`:
    command -v nfpm >/dev/null || { echo "nfpm not found: go install github.com/goreleaser/nfpm/v2/cmd/nfpm@latest" >&2; exit 1; }
    # Rejects an unknown format before the long build.
    scripts/fork/electron/linux-package.sh path {{format}} >/dev/null
    npm run build
    cargo build --release --manifest-path electron/helper/Cargo.toml
    npx electron-builder --config electron/electron-builder.yml --linux dir $(node scripts/fork/electron/electron-dist.mjs)
    # electron-builder writes files as 777; ship them as 755/644 instead.
    chmod -R go-w electron/out/linux-unpacked
    VERSION=$(node -p "require('./package.json').version") nfpm package --packager {{format}} --config electron/linux/nfpm.yaml --target "$(scripts/fork/electron/linux-package.sh path {{format}})"

install format=`scripts/fork/electron/linux-package.sh format`: (build format)
    scripts/fork/electron/linux-package.sh install {{format}}

# Fast iteration on the installed app: rebuild the bundle and repack the asar in place.
# Run `just install` once first; this refreshes app code and the helper, not the electron
# runtime (re-run `just install` after a version bump or electron/ packaging change).
sync:
    #!/usr/bin/env bash
    set -euo pipefail
    npm run build
    stage=$(mktemp -d)
    trap 'rm -rf "$stage"' EXIT
    npx asar extract /opt/Pinniped/resources/app.asar "$stage/app"
    rsync -a --delete dist/ "$stage/app/dist/"
    rsync -a electron/*.cjs "$stage/app/electron/"
    npx asar pack "$stage/app" "$stage/app.asar" --unpack "**/icon.png"
    sudo rsync -a "$stage/app.asar" /opt/Pinniped/resources/app.asar
    sudo rsync -a --delete "$stage/app.asar.unpacked/" /opt/Pinniped/resources/app.asar.unpacked/
    cargo build --release --manifest-path electron/helper/Cargo.toml
    sudo install -m 755 electron/helper/target/release/pinniped-helper /opt/Pinniped/resources/pinniped-helper

# Desktop dev with HMR: vite dev server + an electron window loading it.
dev-electron:
    #!/usr/bin/env bash
    set -euo pipefail
    # The helper runs hotkeys, autostart and screen share audio; dev uses the cargo build output.
    cargo build --release --manifest-path electron/helper/Cargo.toml
    PINNIPED_DEV_PORT={{dev_port}} npx vite --strictPort &
    watcher=$!
    trap 'kill $watcher 2>/dev/null || true' EXIT
    until curl -sf http://localhost:{{dev_port}}/ >/dev/null 2>&1; do
      kill -0 $watcher 2>/dev/null || { echo "vite dev server exited" >&2; exit 1; }
      sleep 0.2
    done
    PINNIPED_DEV_SERVER_URL=http://localhost:{{dev_port}} PINNIPED_DEV_RELOAD=1 npm run electron:start
