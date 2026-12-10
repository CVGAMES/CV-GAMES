import { ArrowLeft, LoaderCircle, Radio, RotateCcw, UsersRound } from 'lucide-react';
import { CvBrandMark } from './CvBrandMark';
import type { QuickMatchState } from '../online/onlineRoom';

interface QuickMatchScreenProps {
  nickname: string;
  state: QuickMatchState | null;
  onRetry: () => void;
  onCancel: () => void;
}

export function QuickMatchScreen({ nickname, state, onRetry, onCancel }: QuickMatchScreenProps) {
  const isSearching = !state || state.status === 'connecting' || state.status === 'searching';
  const isError = state?.status === 'error';

  return (
    <div
      data-testid="quick-match-screen"
      className="fixed inset-0 z-20 overflow-y-auto bg-[rgba(6,11,24,0.9)] text-[#f1f5f9] px-4 py-5 sm:px-8 sm:py-9 flex flex-col items-center justify-center"
    >
      <div className="w-full max-w-xl cv-animate-in">
        <div className="flex items-center justify-between gap-4 mb-5">
          <CvBrandMark compact />
          <button
            type="button"
            data-testid="quick-match-back-btn"
            onClick={onCancel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0e1529] hover:bg-[#16213e] border border-[#1e2d4d] text-xs sm:text-sm font-medium text-[#cbd5e1] hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Cancelar</span>
          </button>
        </div>

        <section className="rounded-3xl border border-[#22d3ee]/35 bg-[#0e1529] p-6 sm:p-8 shadow-[0_20px_60px_rgba(6,182,212,0.12)]">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#06b6d4]/15 border border-[#22d3ee]/35 flex items-center justify-center">
              <UsersRound className="w-6 h-6 text-[#67e8f9]" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#67e8f9]">
                XADREZ ONLINE · 1 VS 1
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Partida rápida</h1>
            </div>
          </div>

          <div className="mt-7 rounded-2xl border border-white/10 bg-[#091226] px-5 py-7 text-center">
            <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center">
              {isSearching ? (
                <>
                  <span className="absolute inset-0 rounded-full border border-[#22d3ee]/25 animate-ping" />
                  <span className="absolute inset-2 rounded-full border border-[#22d3ee]/45" />
                  <Radio className="relative h-8 w-8 text-[#67e8f9]" />
                </>
              ) : isError ? (
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-red-300/40 bg-red-500/10 text-2xl text-red-200">!</span>
              ) : (
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-300/40 bg-emerald-500/10 text-2xl text-emerald-200">✓</span>
              )}
            </div>

            <h2 className="font-display text-xl font-bold text-white" aria-live="polite">
              {isSearching ? 'Procurando partida…' : isError ? 'Não foi possível encontrar partida' : 'Adversário encontrado'}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#aebbd0]">
              {state?.message ?? 'Você entrou na fila. Assim que outra pessoa procurar partida rápida, vocês serão conectados.'}
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-[#cbd5e1]">
              {isSearching && <LoaderCircle className="h-3.5 w-3.5 animate-spin text-[#67e8f9]" />}
              <span>Jogando como <strong className="text-white">{nickname}</strong></span>
            </div>
            {isSearching && (
              <div
                data-testid="quick-match-queue-count"
                aria-live="polite"
                className="mx-auto mt-3 flex w-fit items-center gap-2 rounded-xl border border-[#22d3ee]/25 bg-[#0c1c31] px-3.5 py-2 text-sm text-[#cbd5e1]"
              >
                <UsersRound className="h-4 w-4 text-[#67e8f9]" />
                <span><strong className="text-white">{state?.waitingCount ?? 1}</strong> {state?.waitingCount === 1 ? 'jogador' : 'jogadores'} na fila, incluindo você</span>
              </div>
            )}
          </div>

          {isError && (
            <button
              type="button"
              data-testid="quick-match-retry-btn"
              onClick={onRetry}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#06b6d4] to-[#2563eb] px-4 py-3 font-bold text-white hover:brightness-110 transition cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Procurar novamente
            </button>
          )}

          <p className="mt-5 text-center text-xs leading-relaxed text-[#8192ad]">
            A busca fica ativa enquanto esta tela estiver aberta. Você pode cancelar quando quiser.
          </p>
        </section>
      </div>
    </div>
  );
}
