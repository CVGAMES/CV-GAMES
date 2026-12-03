import { useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Copy, LoaderCircle, UsersRound } from 'lucide-react';
import { CvBrandMark } from './CvBrandMark';
import type { OnlineRoomState } from '../online/onlineRoom';

interface OnlineRoomScreenProps {
  nickname: string;
  room: OnlineRoomState | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onBack: () => void;
  onCancelRoom: () => void;
  joinOnly?: boolean;
}

export function OnlineRoomScreen({
  nickname,
  room,
  onCreateRoom,
  onJoinRoom,
  onBack,
  onCancelRoom,
  joinOnly = false,
}: OnlineRoomScreenProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room?.code ?? '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const handleJoin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length >= 6 && code.length <= 10) onJoinRoom(code);
  };

  return (
    <div
      data-testid="online-room-screen"
      className="fixed inset-0 z-20 overflow-y-auto bg-[rgba(6,11,24,0.9)] text-[#f1f5f9] px-4 py-5 sm:px-8 sm:py-9 flex flex-col items-center justify-center"
    >
      <div className="w-full max-w-2xl cv-animate-in">
        <div className="flex items-center justify-between gap-4 mb-5">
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
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-xl bg-[#8b5cf6]/15 border border-[#a78bfa]/35 flex items-center justify-center">
              <UsersRound className="w-5 h-5 text-[#c4b5fd]" />
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#c4b5fd]">
                PARTIDA ONLINE · 1 VS 1
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Sala de xadrez</h1>
            </div>
          </div>

          <p className="text-sm text-[#cbd5e1] mb-5">
            Perfil ativo: <strong className="text-white">{nickname}</strong>. Quem criar a sala joga com as brancas; quem entrar joga com as pretas.
          </p>

          {room?.status === 'error' ? (
            <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/30 px-4 py-3 text-sm text-red-100">
              {room.message}
              <button type="button" onClick={onCancelRoom} className="block mt-3 text-xs font-bold text-cyan-200 underline underline-offset-4">Tentar novamente</button>
            </div>
          ) : room ? (
            <div className="rounded-2xl border border-[#06b6d4]/35 bg-[#0a1327] p-4 sm:p-5">
              <div className="text-xs uppercase tracking-[0.16em] text-[#94a3b8]">Código da sala</div>
              <div className="mt-2 flex items-center gap-2">
                <div className="font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.2em] text-white">{room.code}</div>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1e3a5f] bg-[#111c35] px-3 py-2 text-xs font-semibold text-cyan-100 hover:border-cyan-300/60"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copiado' : 'Copiar'}
                </button>
              </div>
              <div className="mt-4 flex items-center gap-2 text-sm text-[#cbd5e1]" aria-live="polite">
                {room.status === 'connecting' && <LoaderCircle className="w-4 h-4 animate-spin text-cyan-300" />}
                <span>{room.message}</span>
              </div>
              {room.opponentNickname && (
                <div className="mt-3 rounded-lg bg-[#111c35] px-3 py-2 text-sm">
                  Adversário: <strong className="text-cyan-200">{room.opponentNickname}</strong>
                </div>
              )}
              {room.status === 'disconnected' && (
                <button type="button" onClick={onCancelRoom} className="mt-4 rounded-xl bg-[#17233d] px-4 py-2 text-sm font-bold text-white border border-white/10">Sair da sala</button>
              )}
            </div>
          ) : (
            <div className={`grid gap-4 ${joinOnly ? 'max-w-lg mx-auto' : 'sm:grid-cols-2'}`}>
              {!joinOnly && <button
                type="button"
                data-testid="online-create-room-btn"
                onClick={onCreateRoom}
                className="min-h-40 rounded-2xl border border-cyan-300/45 bg-gradient-to-br from-[#123b77] to-[#111a37] p-5 text-left hover:border-cyan-200 transition-colors"
              >
                <span className="text-[11px] font-bold uppercase tracking-[0.17em] text-cyan-200">Anfitrião · Brancas</span>
                <strong className="mt-2 block font-display text-xl text-white">Criar sala</strong>
                <span className="mt-2 block text-sm leading-relaxed text-[#cbd5e1]">Gere um código para compartilhar com o outro jogador.</span>
              </button>}

              <form onSubmit={handleJoin} className="min-h-40 rounded-2xl border border-[#a78bfa]/40 bg-gradient-to-br from-[#28204b] to-[#111a37] p-5">
                <label htmlFor="online-room-code" className="text-[11px] font-bold uppercase tracking-[0.17em] text-[#c4b5fd]">Convidado · Pretas</label>
                <strong className="mt-2 block font-display text-xl text-white">Entrar na sala</strong>
                <div className="mt-3 flex gap-2">
                  <input
                    id="online-room-code"
                    value={joinCode}
                    onChange={(event) => setJoinCode(event.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))}
                    placeholder="CÓDIGO"
                    minLength={6}
                    maxLength={10}
                    autoComplete="off"
                    className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#080f20] px-3 py-2 font-mono tracking-widest text-white placeholder:text-slate-500 focus:border-cyan-300 focus:outline-none"
                  />
                  <button type="submit" disabled={joinCode.trim().length < 6} className="rounded-lg bg-[#4c1d95] px-4 py-2 text-sm font-bold text-white disabled:opacity-45">Entrar</button>
                </div>
              </form>
            </div>
          )}

          <p className="mt-5 text-xs leading-relaxed text-[#8192ad]">
            As salas existem enquanto os dois jogadores estiverem conectados. O jogo usa o serviço Realtime já configurado no CV GAMES; não precisa criar conta ou tabela extra.
          </p>
        </div>
      </div>
    </div>
  );
}
