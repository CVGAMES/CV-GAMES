import { ArrowLeft, ArrowRight, DoorOpen, Plus, Radio } from 'lucide-react';
import { CvBrandMark } from './CvBrandMark';

interface PvpOptionsScreenProps {
  onQuickMatch: () => void;
  onJoinRoom: () => void;
  onCreateRoom: () => void;
  onBack: () => void;
}

const OPTIONS = [
  {
    id: 'quick-match',
    eyebrow: 'ONLINE · PAREAMENTO AUTOMÁTICO',
    title: 'PARTIDA RÁPIDA',
    description: 'Procure outra pessoa que também esteja na fila e entre automaticamente na partida.',
    icon: Radio,
    accent: 'cyan',
  },
  {
    id: 'join-room',
    eyebrow: 'ONLINE · COM CÓDIGO',
    title: 'ENTRAR NA SALA',
    description: 'Digite o código privado que seu amigo compartilhou com você.',
    icon: DoorOpen,
    accent: 'violet',
  },
  {
    id: 'create-room',
    eyebrow: 'ONLINE · PRIVADA',
    title: 'CRIAR SALA',
    description: 'Gere um código e envie para um amigo entrar na sua partida.',
    icon: Plus,
    accent: 'blue',
  },
] as const;

export function PvpOptionsScreen({ onQuickMatch, onJoinRoom, onCreateRoom, onBack }: PvpOptionsScreenProps) {
  const handlers: Record<(typeof OPTIONS)[number]['id'], () => void> = {
    'quick-match': onQuickMatch,
    'join-room': onJoinRoom,
    'create-room': onCreateRoom,
  };

  return (
    <div
      data-testid="pvp-options-screen"
      className="fixed inset-0 z-20 overflow-y-auto bg-[rgba(6,11,24,0.88)] text-[#f1f5f9] px-5 py-6 sm:px-8 sm:py-10 flex flex-col items-center justify-center"
    >
      <div className="w-full max-w-2xl cv-animate-in">
        <div className="flex items-center justify-between gap-4 mb-6">
          <CvBrandMark compact />
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0e1529] hover:bg-[#16213e] border border-[#1e2d4d] text-xs sm:text-sm font-medium text-[#cbd5e1] hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>
        </div>

        <div className="bg-[#0e1529] border border-[#8b5cf6]/35 rounded-3xl p-5 sm:p-8 shadow-2xl">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#c4b5fd] mb-1.5">
            ONLINE · 2 JOGADORES
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Jogador contra jogador
          </h1>
          <p className="text-sm text-[#94a3b8] mt-1.5 mb-6">
            Escolha como quer encontrar seu adversário.
          </p>

          <div className="grid gap-3">
            {OPTIONS.map((option) => {
              const Icon = option.icon;
              const cyan = option.accent === 'cyan';
              const violet = option.accent === 'violet';
              const border = cyan
                ? 'border-[#22d3ee]/55 hover:border-[#67e8f9]'
                : violet
                  ? 'border-[#a78bfa]/50 hover:border-[#c4b5fd]'
                  : 'border-[#3b82f6]/55 hover:border-[#60a5fa]';
              const iconColors = cyan
                ? 'from-[#06b6d4]/25 to-[#2563eb]/25 border-[#22d3ee]/45 text-[#67e8f9]'
                : violet
                  ? 'from-[#8b5cf6]/25 to-[#06b6d4]/25 border-[#a78bfa]/45 text-[#c4b5fd]'
                  : 'from-[#2563eb]/25 to-[#06b6d4]/25 border-[#60a5fa]/45 text-[#93c5fd]';
              const eyebrowColor = cyan ? 'text-[#67e8f9]' : violet ? 'text-[#c4b5fd]' : 'text-[#93c5fd]';
              const arrowColors = violet ? 'from-[#7c3aed] to-[#2563eb]' : 'from-[#06b6d4] to-[#2563eb]';
              return (
                <button
                  key={option.id}
                  type="button"
                  data-testid={`pvp-${option.id}-btn`}
                  onClick={handlers[option.id]}
                  className={`w-full text-left group bg-[#121c38] hover:bg-[#162347] border-2 ${border} rounded-2xl p-4 sm:p-5 transition-all cursor-pointer shadow-[0_10px_28px_rgba(6,182,212,0.08)]`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${iconColors} border flex items-center justify-center shrink-0`}>
                        <Icon className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                        <div className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] ${eyebrowColor}`}>
                          {option.eyebrow}
                        </div>
                        <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
                          {option.title}
                        </h2>
                        <p className="text-xs sm:text-sm text-[#cbd5e1] mt-1 leading-relaxed">
                          {option.description}
                        </p>
                      </div>
                    </div>
                    <div className={`w-9 h-9 rounded-xl bg-gradient-to-r ${arrowColors} flex items-center justify-center text-white shrink-0 group-hover:translate-x-0.5 transition-transform`}>
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
