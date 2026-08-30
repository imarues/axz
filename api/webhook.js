import { gunzipSync, unzipSync } from 'fflate';

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const API = `https://api.telegram.org/bot${TOKEN}`;
const MAX_IPA = 2 * 1024 * 1024 * 1024;

async function tg(method, body) {
  const r = await fetch(`${API}/${method}`, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)});
  const j = await r.json();
  if (!j.ok) throw new Error(j.description || method+' failed');
  return j.result;
}

function directIpaUrl(text) {
  const m = text?.trim().match(/https?:\/\/\S+/i);
  if (!m) return null;
  return m[0].replace(/[)>\]}.,]+$/,'');
}

function isZipMagic(u8){ return u8[0]===0x50 && u8[1]===0x4b; }

async function download(url) {
  const h = await fetch(url, {method:'HEAD', redirect:'follow'});
  let size = Number(h.headers.get('content-length') || 0);
  if (!size) {
    const r = await fetch(url, {headers:{Range:'bytes=0-0'}, redirect:'follow'});
    const cr = r.headers.get('content-range') || '';
    const m = cr.match(/\/([0-9]+)$/);
    size = m ? Number(m[1]) : 0;
    r.body?.cancel();
  }
  if (size && size > MAX_IPA) throw new Error('IPA أكبر من 2GB.');
  // NOTE: fflate needs the ZIP bytes locally. Vercel Functions have limited memory,
  // so this implementation is intended for smaller IPA URLs; 2GB cannot be reliably
  // processed in a single Vercel Function invocation without external storage/worker.
  const r = await fetch(url, {redirect:'follow'});
  if (!r.ok) throw new Error(`تعذر تحميل الرابط (${r.status}).`);
  const ab = await r.arrayBuffer();
  if (ab.byteLength > MAX_IPA) throw new Error('IPA أكبر من 2GB.');
  return new Uint8Array(ab);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(200).json({ok:true, message:'IPA Dylib Bot'});
  try {
    const update = req.body;
    const msg = update?.message;
    const chatId = msg?.chat?.id;
    const text = msg?.text || '';
    if (!chatId) return res.status(200).json({ok:true});
    const url = directIpaUrl(text);
    if (!url) {
      await tg('sendMessage',{chat_id:chatId,text:'📦 أرسل رابط IPA أو ZIP مباشر.\nمثال: https://example.com/app.ipa'});
      return res.status(200).json({ok:true});
    }
    await tg('sendMessage',{chat_id:chatId,text:'🔍 جاري تحميل وفحص الملف...'});
    const data = await download(url);
    if (!isZipMagic(data)) throw new Error('الرابط لا يبدو ملف IPA/ZIP صالح.');
    const foundNames = [];
    const files = unzipSync(data, {
      filter(file) {
        const isDylib = /\.dylib$/i.test(file.name);
        if (isDylib) foundNames.push(file.name);
        return isDylib;
      }
    });
    const dylibs = Object.entries(files);
    if (!dylibs.length) {
      await tg('sendMessage',{chat_id:chatId,text:'❌ لم يتم العثور على أي ملف .dylib داخل التطبيق.'});
      return res.status(200).json({ok:true});
    }
    if (foundNames.length !== dylibs.length) {
      // بعض الأسماء المطابقة للفلتر لم تُفك (غالباً حجم صفر أو رابط رمزي داخل الـ ZIP)
      const missing = foundNames.filter(n => !files[n] || files[n].length === 0);
      if (missing.length) {
        await tg('sendMessage',{chat_id:chatId,text:`⚠️ تنبيه: ${missing.length} من أصل ${foundNames.length} ملف dylib حجمها صفر أو تعذر فكها (قد تكون symlinks):\n${missing.slice(0,15).join('\n')}`});
      }
    }
    await tg('sendMessage',{chat_id:chatId,text:`✅ تم العثور على ${dylibs.length} ملف Dylib (من إجمالي ${foundNames.length} تطابق بالاسم). جاري الإرسال...`});
    for (const [name, bytes] of dylibs) {
      const blob = new Blob([bytes], {type:'application/octet-stream'});
      const form = new FormData();
      form.append('chat_id', String(chatId));
      form.append('document', blob, name.split('/').pop());
      const r = await fetch(`${API}/sendDocument`, {method:'POST', body:form});
      if (!r.ok) throw new Error(`Telegram sendDocument failed: ${r.status}`);
    }
    await tg('sendMessage',{chat_id:chatId,text:'✅ اكتمل استخراج وإرسال جميع ملفات Dylib.'});
    return res.status(200).json({ok:true,count:dylibs.length});
  } catch (e) {
    console.error(e);
    if (req.body?.message?.chat?.id) {
      try { await tg('sendMessage',{chat_id:req.body.message.chat.id,text:`❌ ${e.message || 'حدث خطأ غير متوقع.'}`}); } catch {}
    }
    return res.status(200).json({ok:false});
  }
}
