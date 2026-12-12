# Configuração do login Google

O front-end já inicia o OAuth do Google, pede um nick e só cria o perfil depois da confirmação. O nick fica reservado à conta autenticada, e o navegador sincroniza o progresso com `cv_player_progress`. Para ativar o login publicado, conclua a configuração abaixo.

## 1. Google Cloud

Crie um cliente OAuth do tipo **Aplicativo da Web**. Em **Origens JavaScript autorizadas**, informe `https://cvgames.com.br` e, se for usar um servidor local, a origem local usada no desenvolvimento.

Em **URIs de redirecionamento autorizados**, copie exatamente o callback exibido na tela do provedor Google do projeto Supabase. Guarde o ID e o segredo do cliente; não coloque o segredo neste repositório.

## 2. Supabase Auth

No painel Supabase, abra **Authentication → Sign In / Providers → Google**, ative o provedor e cole o ID e o segredo OAuth. Em **URL Configuration**, defina `https://cvgames.com.br` como Site URL e permita os endereços de retorno usados pelo site:

- `https://cvgames.com.br/`
- `https://cvgames.com.br/index.html`
- `https://cvgames.com.br/perfil.html`
- `https://cvgames.com.br/games/cv-starfall/`

Inclua a origem local somente enquanto estiver desenvolvendo. O cliente do site já usa fluxo PKCE e retorna para a página onde o login foi iniciado.

## 3. Banco de dados e redefinição inicial

Depois das migrações atuais do Starfall, execute uma vez `google-login-and-progress-migration.sql` no SQL Editor do projeto Supabase. Essa migração cria perfis com nick único, políticas de acesso por conta e sincronização atômica do progresso. Conforme solicitado, ela também apaga os placares remotos e zera CV Coins, conquistas e desbloqueios antigos do Starfall.

Se `google-login-and-progress-migration.sql` já foi executado antes desta correção, execute apenas `google-login-linked-identity-fix.sql`. Essa atualização permite reconhecer uma identidade Google vinculada a uma conta Supabase já existente, mesmo quando o provedor principal da conta continua sendo e-mail. Ela não repete o reset de dados.

Após publicar o front-end, `progress-reset.js` limpa uma vez os dados antigos mantidos em cada navegador. Os perfis e os nicks existentes no Supabase são preservados.

## 4. Perfil Poder

As ferramentas administrativas e as vantagens reservadas ao perfil Poder exigem a claim `app_metadata.cv_profile = "poder"` na conta protegida do Supabase Auth. Mantenha essa claim somente nessa conta. As demais contas Google podem escolher qualquer nick disponível, mas não recebem poderes ou naves por causa de nicks antigos.

## 5. Fluxo para jogadores

Na primeira visita, a tela inicial oferece login Google ou modo Jogador offline. A conta Google escolhe um nick, revisa a confirmação e então salva o perfil. O avatar do Google é usado quando a conta fornece uma URL de foto. O modo offline continua local neste aparelho, sem nick personalizado nem sincronização de conta.

Referências: [configuração do Google no Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) e [URLs de retorno do Supabase Auth](https://supabase.com/docs/guides/auth/redirect-urls).
