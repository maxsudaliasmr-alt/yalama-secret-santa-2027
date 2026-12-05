
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const path = require("path");

const app = express();
const db = new Database(process.env.DB_FILE || "secret-santa.sqlite");
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) throw new Error("Set ADMIN_PASSWORD before starting.");

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "30kb" }));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 90 }));
app.use(express.static(path.join(__dirname, "public")));
app.get("/join/:token", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

db.exec(`
CREATE TABLE IF NOT EXISTS participants (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 full_name TEXT NOT NULL,
 invite_hash TEXT NOT NULL UNIQUE,
 registered INTEGER NOT NULL DEFAULT 0,
 recipient_id INTEGER,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);

const hash = token => crypto.createHash("sha256").update(token).digest("hex");
const makeToken = () => crypto.randomBytes(24).toString("base64url");
const adminOnly = (req,res,next) => {
 const p = req.headers["x-admin-password"] || "";
 if (!crypto.timingSafeEqual(Buffer.from(hash(p), "hex"), Buffer.from(hash(ADMIN_PASSWORD), "hex"))) {
   return res.status(401).json({error:"Admin giriş məlumatı yanlışdır."});
 }
 next();
};
const setting = key => db.prepare("SELECT value FROM settings WHERE key=?").get(key)?.value;
const setSetting = (key,value) => db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key,value);

app.get("/api/status", (req,res) => res.json({drawn: setting("drawn")==="1", registrationOpen: setting("registrationOpen")!=="0"}));

app.post("/api/admin/login", (req,res) => {
 const p = String(req.body.password || "");

 const a = Buffer.from(hash(p), "hex"), b = Buffer.from(hash(ADMIN_PASSWORD), "hex");
 if (!crypto.timingSafeEqual(a,b)) return res.status(401).json({error:"Şifrə yanlışdır."});
 res.json({ok:true});
});

app.get("/api/admin/participants", adminOnly, (req,res) => {
 const rows = db.prepare(`SELECT id,full_name,registered,recipient_id FROM participants ORDER BY full_name`).all();
 const byId = new Map(rows.map(x=>[x.id,x.full_name]));
 res.json(rows.map(x=>({...x, recipient: x.recipient_id ? byId.get(x.recipient_id) : null})));
});

app.post("/api/admin/participants", adminOnly, (req,res) => {
 if (setting("drawn")==="1") return res.status(409).json({error:"Püşkatma artıq keçirilib."});
 const names = Array.isArray(req.body.names) ? req.body.names : [];
 const insert = db.prepare("INSERT INTO participants(full_name,invite_hash) VALUES(?,?)");
 const created = [];
 const tx = db.transaction(() => {
   for (const raw of names) {
     const name = String(raw).trim().replace(/\s+/g," ");
     if (!name || name.length>120) continue;
     const token = makeToken();
     const result = insert.run(name,hash(token));
     created.push({name, link:`${req.protocol}://${req.get("host")}/join/${token}`});
   }
 });
 try { tx(); } catch(e) { return res.status(400).json({error:"Adların əlavə edilməsi alınmadı. Təkrar adları yoxlayın."}); }
 res.json({created});
});

app.post("/api/join/:token", (req,res) => {
 if (setting("registrationOpen")==="0") return res.status(403).json({error:"Qeydiyyat bağlanıb."});
 if (setting("drawn")==="1") return res.status(403).json({error:"Oyun artıq başlayıb."});
 const row = db.prepare("SELECT id,full_name,registered FROM participants WHERE invite_hash=?").get(hash(req.params.token));
 if (!row) return res.status(404).json({error:"Şəxsi dəvət linki etibarlı deyil."});
 if (row.registered) return res.status(409).json({error:"Bu linklə qeydiyyat artıq təsdiqlənib."});
 db.prepare("UPDATE participants SET registered=1 WHERE id=?").run(row.id);
 res.json({ok:true,name:row.full_name});
});

app.get("/api/result/:token", (req,res) => {
 const row = db.prepare("SELECT id,full_name,recipient_id FROM participants WHERE invite_hash=? AND registered=1").get(hash(req.params.token));
 if (!row) return res.status(404).json({error:"Şəxsi link tapılmadı və ya qeydiyyat təsdiqlənməyib."});
 if (setting("drawn")!=="1" || !row.recipient_id) return res.status(403).json({error:"Nəticə hələ açıqlanmayıb."});
 const recipient = db.prepare("SELECT full_name FROM participants WHERE id=?").get(row.recipient_id);
 res.json({name:row.full_name, recipient:recipient.full_name});
});

app.post("/api/admin/registration", adminOnly, (req,res) => {
 if (setting("drawn")==="1") return res.status(409).json({error:"Oyun artıq başlayıb."});
 setSetting("registrationOpen", req.body.open ? "1":"0");
 res.json({ok:true});
});

app.post("/api/admin/draw", adminOnly, (req,res) => {
 if (setting("drawn")==="1") return res.status(409).json({error:"Püşkatma artıq keçirilib."});
 const people = db.prepare("SELECT id FROM participants WHERE registered=1 ORDER BY id").all();
 if (people.length < 2) return res.status(400).json({error:"Püşkatma üçün ən azı 2 iştirakçı qeydiyyatdan keçməlidir."});
 // Sattolo shuffle creates one cycle: nobody draws themselves and nobody is assigned twice.
 const recipients = people.map(x=>x.id);
 for (let i=recipients.length-1;i>0;i--) {
   const j = crypto.randomInt(0,i);
   [recipients[i],recipients[j]]=[recipients[j],recipients[i]];
 }
 const tx = db.transaction(() => {
   people.forEach((p,i)=>db.prepare("UPDATE participants SET recipient_id=? WHERE id=?").run(recipients[i],p.id));
   setSetting("drawn","1");
   setSetting("registrationOpen","0");
 });
 tx();
 res.json({ok:true,count:people.length});
});
app.post("/api/admin/reset-draw", adminOnly, (req, res) => {
  db.prepare("UPDATE participants SET recipient_id = NULL").run();
  setSetting("draw", "0");
  setSetting("registrationOpen", "1");
  res.json({ ok: true });
});
app.listen(PORT, () => console.log(`Secret Santa listening on ${PORT}`));
