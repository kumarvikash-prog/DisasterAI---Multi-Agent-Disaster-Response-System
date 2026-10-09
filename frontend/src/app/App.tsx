import { ErrorBoundary } from "../shared/components/ErrorBoundary";
import { NetworkStatusBanner } from "../shared/components/NetworkStatusBanner";
import { Providers } from "./providers";
import { AppRouter } from "./router";

export function App() {
  return (
    <ErrorBoundary>
      <Providers>
        <NetworkStatusBanner />
        <AppRouter />
      </Providers>
    </ErrorBoundary>
  );
}
