-- Salas privadas de CV QUADRADOS e CV DAMAS.
-- Registro SQL das políticas configuradas em Supabase > Realtime > Policies.
-- Neste projeto, realtime.messages pertence a supabase_realtime_admin; não execute
-- este arquivo como postgres no SQL Editor, pois essa função não é proprietária da tabela.
-- Os canais são temporários; tabuleiro, nick e movimentos não ficam gravados no banco.
-- Os dois jogadores precisam estar conectados a uma conta CV Games.

drop policy if exists "cv_board_rooms_authenticated_read" on realtime.messages;
drop policy if exists "cv_board_rooms_authenticated_send" on realtime.messages;

create policy "cv_board_rooms_authenticated_read"
on realtime.messages
for select
to authenticated
using (
  (select auth.uid()) is not null
  and extension in ('broadcast', 'presence')
  and realtime.topic() ~ '^cv-board:(cv-damas|cv-quadrados):[A-HJ-NP-Z2-9]{9}$'
);

create policy "cv_board_rooms_authenticated_send"
on realtime.messages
for insert
to authenticated
with check (
  (select auth.uid()) is not null
  and extension in ('broadcast', 'presence')
  and realtime.topic() ~ '^cv-board:(cv-damas|cv-quadrados):[A-HJ-NP-Z2-9]{9}$'
);
