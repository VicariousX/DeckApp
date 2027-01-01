import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./theme/buttons.css";
import "./ui/tokens/spacing.css";
import "./ui/tokens/motion.css";
import "./ui/tokens/colors.css";
import "./ui/density/airy.css";
import "./styles/responsive.css";
import "./ui/backgrounds/bg-hero.css";
import "./styles/pageChrome.css";
import "./ui/chrome.css";
import "./styles/flow.css";
import "./theme/styles.css";

import App from "./App.tsx";
import { AuthProvider } from "./auth/AuthProvider";
import { ArtPreferencesProvider } from "./auth/ArtPreferencesProvider";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ThemeProvider } from "./theme/ThemeProvider";
import { bootMechanics } from "./services/mechanicCatalog";
import { bootCatalog } from "./lib/catalog/manager";
import { installHaptics } from "./lib/haptics";
import { keepServerReady } from "./lib/wakeServer";

void bootCatalog();
void bootMechanics();
installHaptics();
keepServerReady();

const queryClient = new QueryClient();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary outermost>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemeProvider>
            <ArtPreferencesProvider>
              <App />
            </ArtPreferencesProvider>
          </ThemeProvider>
        </AuthProvider>
        <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>
);
