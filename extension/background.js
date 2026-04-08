/**
 * HokieHints — Background Service Worker (MV3)
 * Opens the side panel when the user clicks the toolbar action.
 */

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.error("HokieHints: sidePanel setup failed", err));
