# IPA Dylib Telegram Bot — Vercel only

## Environment variable
`TELEGRAM_BOT_TOKEN` = BotFather token

## رفع المشروع على GitHub
```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/USERNAME/REPO-NAME.git
git push -u origin main
```

## Deploy
1. ارفع الريبو لـ GitHub (خطوات فوق).
2. Import المشروع داخل Vercel من نفس الريبو.
3. Add `TELEGRAM_BOT_TOKEN` in Project Settings → Environment Variables.
4. Deploy.
5. Set the Telegram webhook:

`https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://YOUR-DOMAIN.vercel.app/api/webhook`

## ملاحظة عن الذاكرة (خطة Hobby المجانية)
`vercel.json` مضبوط على `memory: 1024` و `maxDuration: 60` (أقصى حدود الخطة المجانية). مع هذه الحدود، أفضل حد آمن لحجم IPA هو حوالي **150-250MB**؛ ملفات أكبر (400MB+) معرضة لتجاوز حد الذاكرة أو الوقت وممكن تفشل. لو رفعت لخطة Pro تقدر ترفع القيم (`memory` لغاية 3009، `maxDuration` لغاية 300).

## Important limitation
This code reads the complete IPA into memory to parse its ZIP directory. It is suitable for small/medium IPA URLs, but it does **not** reliably support 2GB IPA files on Vercel Functions. A true 2GB implementation needs external object storage or a long-running worker/process. Do not assume the 2GB requirement is satisfied by this Vercel-only package.

