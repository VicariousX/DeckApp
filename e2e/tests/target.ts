/**
 * Where the tests run. Without these settings they use sample data on this computer.
 * With all three, they sign in to the real site with an account made for testing.
 */
const { DECKAPP_URL, DECKAPP_TEST_EMAIL, DECKAPP_TEST_PASSWORD } = process.env;

function readLive() {
  if (!DECKAPP_URL) return null;
  if (!DECKAPP_TEST_EMAIL || !DECKAPP_TEST_PASSWORD) {
    throw new Error("DECKAPP_URL is set, so DECKAPP_TEST_EMAIL and DECKAPP_TEST_PASSWORD are needed too. See e2e/README.md.");
  }
  return { url: DECKAPP_URL, email: DECKAPP_TEST_EMAIL, password: DECKAPP_TEST_PASSWORD };
}

export const live = readLive();
