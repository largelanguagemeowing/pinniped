#!/bin/bash

# RPM passes the number of versions still installed: 0 when the package is removed, 1 or more when
# it is replaced by an upgrade. An upgrade keeps the link and the AppArmor profile.
# pacman runs this on removal only, and passes the removed version, which fails the test below.
if [ "${1:-0}" -ge 1 ] 2>/dev/null; then
    exit 0
fi

# Delete the link to the binary
# update-alternatives --remove <name> <path>: 'path' must be the registered alternative binary,
# not the generic symlink — see https://man7.org/linux/man-pages/man1/update-alternatives.1.html
if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --remove 'pinniped' '/opt/Pinniped/pinniped'
else
    rm -f '/usr/bin/pinniped'
fi

APPARMOR_PROFILE_DEST='/etc/apparmor.d/pinniped'

# Remove and unload apparmor profile.
if [ -f "$APPARMOR_PROFILE_DEST" ]; then
  # Unload the profile from the running kernel before deleting the file so the
  # policy is not left enforced until the next reboot.  Mirror the chroot guard
  # used in the after-install script — live AppArmor operations are not
  # meaningful inside a chroot.
  # https://wiki.debian.org/AppArmor/HowToUse
  if apparmor_status --enabled > /dev/null 2>&1; then
    if ! { [ -x '/usr/bin/ischroot' ] && /usr/bin/ischroot; } && hash apparmor_parser 2>/dev/null; then
      apparmor_parser --remove "$APPARMOR_PROFILE_DEST" || true
    fi
  fi
  rm -f "$APPARMOR_PROFILE_DEST"
fi