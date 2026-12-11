import { Component, ErrorInfo, ReactNode } from 'react';
import { RefreshCcw, AlertCircle } from 'lucide-react';
import { safeStorageGetItem } from '../lib/safeStorage';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string | null;
}

function detectIsFrench(): boolean {
  const saved = safeStorageGetItem('mboafit_lang');
  if (saved === 'fr') return true;
  if (saved === 'en') return false;
  if (typeof navigator !== 'undefined' && navigator.language?.startsWith('fr')) {
    return true;
  }
  return false;
}

/**
 * Top-level React ErrorBoundary so any unexpected runtime error renders a calm
 * recovery screen instead of leaving a blank white or black viewport.
 */
export class AppErrorBoundary extends Component<Props, State> {
  declare props: Readonly<Props>;
  declare setState: (state: Partial<State>) => void;
  public state: State = { hasError: false, errorMessage: null };

  static getDerivedStateFromError(error: unknown): State {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'Unexpected screen error';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('[MboaFit] Unhandled UI error:', error, info?.componentStack);
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  handleReload = (): void => {
    if (typeof window !== 'undefined' && window.location) {
      window.location.reload();
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isFr = detectIsFrench();

    return (
      <div
        data-testid="app-error-boundary"
        role="alert"
        className="h-dvh-shell w-full bg-[#08241A] text-emerald-50 flex items-center justify-center p-6"
      >
        <div className="w-full max-w-sm bg-[#0C3325] border border-emerald-800/80 rounded-3xl p-6 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/40 text-amber-300 mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-white">
              {isFr ? 'Un petit souci d’affichage est survenu' : 'Something interrupted this screen'}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed">
              {isFr
                ? 'Vos repas enregistrés restent en sécurité sur cet appareil. Appuyez ci-dessous pour reprendre.'
                : 'Your saved meals remain safe on this device. Tap below to reload the screen cleanly.'}
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#34D399] hover:bg-emerald-300 text-[#052016] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCcw className="w-4 h-4 shrink-0" />
              <span>{isFr ? 'Recharger MboaFit' : 'Reload MboaFit'}</span>
            </button>
            <button
              type="button"
              onClick={this.handleRetry}
              className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-[#08241A] hover:bg-emerald-950 border border-emerald-700/70 text-emerald-100 text-xs font-bold transition-colors"
            >
              {isFr ? 'Réessayer sans recharger' : 'Try again'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default AppErrorBoundary;
