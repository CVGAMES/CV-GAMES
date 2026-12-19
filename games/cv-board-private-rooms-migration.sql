-- Salas privadas e fila rápida de CV QUADRADOS, CV DAMAS, CV XADREZ e JOGO DA VELHA.
-- Execute pelo painel do Supabase Realtime > Policies, ou com o proprietário
-- de realtime.messages. A tabela é do sistema e pode rejeitar esta migração
-- quando executada como postgres pelo SQL Editor.
-- Os canais são temporários; tabuleiro, nick e movimentos não ficam gravados.
-- A fila mostra apenas o total de pessoas aguardando e usa o nome "Jogador"
-- para quem não tem conta. Partidas ainda não atualizam ranking nem progresso.

drop policy if exists "cv_board_rooms_authenticated_read" on realtime.messages;
drop policy if exists "cv_board_rooms_authenticated_send" on realtime.messages;
drop policy if exists "cv_board_guest_online_read" on realtime.messages;
drop policy if exists "cv_board_guest_online_send" on realtime.messages;

create policy "cv_board_guest_online_read"
on realtime.messages
for select
to anon, authenticated
using (
  extension in ('broadcast', 'presence')
  and (
    realtime.topic() ~ '^cv-board:(cv-damas|cv-quadrados|cv-xadrez|cv-jogo-da-velha):[A-HJ-NP-Z2-9]{9}$'
    or realtime.topic() ~ '^cv-board-queue:(cv-damas|cv-quadrados|cv-xadrez|cv-jogo-da-velha)$'
  )
);

create policy "cv_board_guest_online_send"
on realtime.messages
for insert
to anon, authenticated
with check (
  extension in ('broadcast', 'presence')
  and (
    realtime.topic() ~ '^cv-board:(cv-damas|cv-quadrados|cv-xadrez|cv-jogo-da-velha):[A-HJ-NP-Z2-9]{9}$'
    or realtime.topic() ~ '^cv-board-queue:(cv-damas|cv-quadrados|cv-xadrez|cv-jogo-da-velha)$'
  )
);
