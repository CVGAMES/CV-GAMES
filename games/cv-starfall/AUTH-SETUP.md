# Configuração de login e contas

Use o guia atualizado [google-login-setup.md](google-login-setup.md) para configurar Google OAuth, URLs de retorno do Supabase, a claim protegida do perfil Poder e a migração de perfis.

As regras antigas por apelido que aparecem em migrações históricas foram substituídas. Em um projeto Supabase existente, execute primeiro as migrações atuais necessárias do Starfall e rode `google-login-and-progress-migration.sql` por último. Não reaplique migrações antigas de allowlist depois dela, pois elas restauram permissões por apelido.
