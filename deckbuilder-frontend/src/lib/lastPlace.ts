const KEY = "deckapp.lastPlace";

/** The last page looked at that is not the account page, so signing in can lead back to it. */
export function rememberPlace(path: string) {
  try {
    sessionStorage.setItem(KEY, path);
  } catch {
    // Without storage, signing in leads home.
  }
}

export function lastPlace(): string {
  try {
    return sessionStorage.getItem(KEY) || "/";
  } catch {
    return "/";
  }
}
