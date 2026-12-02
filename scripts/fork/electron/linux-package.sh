#!/bin/sh
# The Linux package formats the justfile builds with nfpm and installs.
#   linux-package.sh format          the nfpm packager for this distro
#   linux-package.sh path <format>   where the package is written
#   linux-package.sh install <format>
set -eu
cd "$(dirname "$0")/../../.."

usage() {
    echo "usage: $0 format | path rpm|archlinux | install rpm|archlinux" >&2
    exit 2
}

# From os-release's ID and ID_LIKE; which package tools are installed says nothing, as either
# distro family can install the other's.
format() {
    . /etc/os-release
    for id in $ID ${ID_LIKE:-}; do
        case $id in
            arch) echo archlinux; return ;;
            fedora | rhel | suse) echo rpm; return ;;
        esac
    done
    echo "no package format known for $ID; name one: just install rpm|archlinux" >&2
    exit 1
}

path() {
    case $1 in
        rpm) extension=rpm ;;
        archlinux) extension=pkg.tar.zst ;;
        *) usage ;;
    esac
    version=$(node -p "require('./package.json').version")
    echo "electron/out/Pinniped-$version-x86_64.$extension"
}

install_package() {
    package=$(path "$1")
    case $1 in
        # Locally built and unsigned; newer rpm rejects unsigned packages by default.
        rpm) sudo rpm -Uvh --force --nosignature "$package" ;;
        archlinux) sudo pacman -U "$package" ;;
    esac
}

case ${1:-} in
    format) format ;;
    path) path "${2:-}" ;;
    install) install_package "${2:-}" ;;
    *) usage ;;
esac
