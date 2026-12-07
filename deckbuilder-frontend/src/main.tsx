import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./theme/buttons.css";
import "./ui/tokens/spacing.css";
import "./ui/tokens/motion.css";
import "./ui/tokens/colors.css";
import "./ui/themes/premium.css";
import "./ui/themes/arcane.css";
import "./ui/themes/all-themes.css";
import "./ui/density/airy.css";
import "./styles/responsive.css";
import "./ui/backgrounds/bg-hero.css";
import "./styles/pageChrome.css";
import "./ui/chrome.css";
import "./styles/flow.css";

import App from "./App.tsx";
import { AuthProvider } from "./auth/AuthProvider";
import { ArtPreferencesProvider } from "./auth/ArtPreferencesProvider";
import { ThemeProvider } from "./theme/ThemeProvider";
import { bootCatalog } from "./lib/catalog/manager";
import { installHaptics } from "./lib/haptics";

void bootCatalog();
installHaptics();

const queryClient = new QueryClient();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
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
  </StrictMode>
);
