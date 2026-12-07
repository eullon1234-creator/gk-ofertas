# Notificação push no GK OFERTAS (OneSignal — conta grátis)

O site já está preparado para enviar notificação push quando uma oferta nova
subir. Falta só criar a conta grátis no OneSignal e colar o App ID no código.
**Nenhuma conta foi criada e nenhum App ID foi inventado** — isso só você
(o dono) faz, com o seu e-mail.

## Passo 1 — Criar a conta grátis no OneSignal

1. Abra https://onesignal.com e toque em **Get Started Free** / **Sign Up**.
2. Crie a conta com o seu e-mail (o plano gratuito não pede cartão).
3. Confirme o e-mail, se o OneSignal pedir.

## Passo 2 — Criar o app Web Push

1. No painel do OneSignal, toque em **New App/Website** (ou **Add App**).
2. Dê o nome **GK OFERTAS**.
3. Escolha o tipo **Web** (Web Push).
4. Na configuração do site, preencha:
   - **Site URL:** `https://eullon1234-creator.github.io/gk-ofertas/`
   - **Site Name:** `GK OFERTAS`
   - Deixe o resto como está (o OneSignal já deixa o arquivo
     `OneSignalSDKWorker.js` pronto — ele já existe na raiz do site).
5. Salve. O OneSignal vai mostrar o **App ID** (um código parecido com
   `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`). Copie esse código.

## Passo 3 — Colar o App ID no site

1. Abra o arquivo `scripts/app.js` do repositório `eullon1234-creator/gk-ofertas`.
2. No topo do arquivo, encontre esta linha:

   ```js
   const ONESIGNAL_APP_ID = '';
   ```

3. Cole o App ID entre as aspas:

   ```js
   const ONESIGNAL_APP_ID = 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx';
   ```

4. Salve e faça o commit no `main`. Pronto: a partir daí, quem abrir o site
   no celular vai ver o pedido de permissão para receber notificações.

> **Atenção:** nunca coloque senha do OneSignal no código nem no chat.
> Só o App ID (que é público e seguro de expor) vai no `app.js`.

## Passo 4 — Enviar a notificação quando subir uma oferta nova

1. Depois que a oferta nova estiver no ar (site atualizado), abra o painel
   do OneSignal.
2. Vá em **Messages → New Push** (ou **New Notification**).
3. Escreva a mensagem, por exemplo:
   - **Título:** `🔥 Oferta imperdível no GK OFERTAS!`
   - **Mensagem:** `TV Philco 60" 4K por R$ 2.649 no Pix — corre que acaba!`
4. Em **Link / URL**, cole `https://tinyurl.com/gk-ofertas`.
5. Toque em **Send** (ou agende o envio para o melhor horário).

Quem instalou o app e aceitou as notificações recebe o aviso mesmo com o
app fechado.

## Como testar

1. Abra https://tinyurl.com/gk-ofertas no Chrome do celular.
2. Aceite o pedido de permissão de notificações.
3. Envie uma notificação de teste pelo painel do OneSignal
   (**Messages → New Push → Send to Test Device**, ou envie para todos).
4. A notificação deve chegar no celular em poucos segundos.

## Dúvidas frequentes

- **Não apareceu o pedido de permissão?** Confira se o App ID foi colado
  certo no `app.js` e se o site foi atualizado (atualize a página e limpe
  o cache se preciso).
- **Só funciona no Chrome/Android?** A push na web funciona melhor no
  Chrome e no Edge (Android e computador). No iPhone, a notificação só
  chega se a pessoa instalou o app na tela inicial (PWA) pelo Safari.
- **O plano grátis tem limite?** Sim, o OneSignal gratuito permite um
  número limitado de inscritos e envios por mês — para o tamanho atual do
  GK OFERTAS, cabe tranquilo. Se crescer muito, o próprio painel avisa.
