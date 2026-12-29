# Setup

**You need:** MT5 desktop running your bot on a Windows PC or Windows VPS that stays on. The MT5 phone apps cannot run bots. Your users only need a phone.

## 1. Put the website online
1. Upload `server.js` and `index.html` to a Node.js host (Render, Railway or your own VPS). Use an HTTPS address.
2. Set two environment variables:
   - `BOT_KEY`: a long secret, only for your MT5
   - `USER_CODE`: the code you give your users
3. Start command: `node server.js`

Some hosts wipe files on restart, which clears the closed-signal history.

## 2. Connect MT5
Use the updated `XFundamentalEA.mq5`: copy it to MQL5 > Experts, compile it, and re-attach it to your gold chart (check your settings afterwards). It still needs `MQL5\Images\XFundamentalEA.bmp` to compile. Test on a demo account first.

1. In MT5: File > Open Data Folder > MQL5 > Experts. Copy `SignalBridge.mq5` there.
2. Open it in MetaEditor and press Compile.
3. Tools > Options > Expert Advisors: tick "Allow WebRequest for listed URL" and add your site address.
4. Drag SignalBridge onto a **second chart** (your bot stays on its own chart).
5. Set `ServerUrl` (your address followed by `/api/bot`), `BotKey`, and your bot's `BotMagic` number.

## 3. Users
Send them the site address and `USER_CODE`.
- iPhone: open in Safari > Share > Add to Home Screen
- Android: open in Chrome > menu > Add to Home screen
