// Handles the "Install app" banner shown near the top of the site.
//
// Android/Chrome: the browser fires 'beforeinstallprompt' when the site
// qualifies. We capture that event, stop Chrome's own automatic banner,
// and show our own — so it's consistent and visible rather than
// dependent on Chrome's internal heuristics/timing.
//
// iOS Safari: there is no install-prompt API at all — Apple only allows
// the manual Share -> "Add to Home Screen" path. So instead of trying to
// trigger anything, we show the same banner but it opens a short
// instructions overlay when tapped.
//
// If the site is already running as an installed app (standalone mode),
// or the person dismissed the banner recently, it stays hidden.

const DISMISS_KEY = 'installBannerDismissedUntil';
const DISMISS_DAYS = 7;

function isStandalone(){
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true; // older iOS Safari flag
}

function isIOS(){
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function recentlyDismissed(){
  const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
  return Date.now() < until;
}

function dismissBanner(){
  document.getElementById('installBanner').style.display = 'none';
  const until = Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000;
  localStorage.setItem(DISMISS_KEY, String(until));
}

export function initInstallBanner(){
  if(isStandalone() || recentlyDismissed()) return;

  const banner = document.getElementById('installBanner');
  const installBtn = document.getElementById('installBtn');
  const dismissBtn = document.getElementById('installDismiss');

  dismissBtn.addEventListener('click', dismissBanner);

  let deferredPrompt = null;

  if(isIOS()){
    // No install API exists here — show the banner and open manual
    // instructions when tapped.
    document.getElementById('installBannerText').textContent =
      'Install CBU Marketplace as an app for quicker access.';
    banner.style.display = 'flex';
    installBtn.addEventListener('click', ()=>{
      document.getElementById('iosInstallOverlay').classList.add('open');
    });
  } else {
    // Android/Chrome (and other Chromium browsers): wait for the real
    // browser signal that installation is actually available before
    // showing anything, so we never show a button that doesn't work.
    window.addEventListener('beforeinstallprompt', (e)=>{
      e.preventDefault();
      deferredPrompt = e;
      banner.style.display = 'flex';
    });

    installBtn.addEventListener('click', async ()=>{
      if(!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      banner.style.display = 'none';
    });

    window.addEventListener('appinstalled', ()=>{
      banner.style.display = 'none';
    });
  }
}
