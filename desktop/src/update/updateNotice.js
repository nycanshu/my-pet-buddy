// What the user is told about an update: the popover card and the tray item.
//
// macOS: the app is unsigned and ships only a .dmg, so it can't install an
// update itself. As soon as one is available we offer a Download that opens
// the release page. Windows: the update downloads in the background; we only
// speak up once it's ready, and offer a restart (it also installs on quit).

const RELEASES = 'https://github.com/nycanshu/my-pet-buddy/releases/tag/v';

function releaseUrl(version) {
  return RELEASES + version;
}

// platform: process.platform; status: 'none' | 'available' | 'downloaded'.
// Returns null when there's nothing to say.
function noticeFor({ platform, status, version, dismissedVersion = null }) {
  if (!version || status === 'none') return null;
  const showCard = dismissedVersion !== version;   // "Later" hides the card for this version only
  if (platform === 'win32') {
    if (status !== 'downloaded') return null;
    return {
      version, showCard, action: 'install',
      title: `Update ready: version ${version}`,
      text: 'Already downloaded. Restart to install it; your pet is back in a few seconds.',
      button: 'Restart to update',
      menuLabel: `Restart to Update (${version})`,
    };
  }
  return {
    version, showCard, action: 'download',
    title: `Version ${version} is available`,
    text: 'Download it from GitHub and drag it into Applications. Your pet and settings stay as they are.',
    button: 'Download',
    menuLabel: `Download Update (${version})…`,
  };
}

module.exports = { noticeFor, releaseUrl };
