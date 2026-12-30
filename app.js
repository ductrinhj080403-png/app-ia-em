import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, signInWithPopup, GoogleAuthProvider,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, updateProfile, signOut
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  doc, collection, getDoc, setDoc, updateDoc, onSnapshot, writeBatch, deleteField, serverTimestamp,
  FieldPath, waitForPendingWrites, terminate, clearIndexedDbPersistence
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { firebaseConfig } from "./config.js";
import { diagnose } from "./diagnose.js";

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, "0");
const dayKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const monthKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1);
const clock = t => { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const clip = s => (typeof s === "string" ? s.trim().slice(0, 40) : "");
const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };

const TYPES = [
  ["Viên cứng", '<circle cx="6" cy="15" r="4"/><circle cx="16" cy="9" r="4.5"/><circle cx="26" cy="16" r="4"/><circle cx="34" cy="9" r="4"/>'],
  ["Khúc lổn nhổn", '<circle cx="9" cy="13" r="6"/><circle cx="16" cy="11" r="7"/><circle cx="24" cy="14" r="7"/><circle cx="31" cy="12" r="6"/>'],
  ["Khúc nứt", '<rect x="3" y="6" width="34" height="12" rx="6"/><path d="M13 6l-2 5M22 6l2 6M31 7l-2 5" stroke="var(--surface)" stroke-width="1.5" fill="none"/>'],
  ["Mềm, trơn", '<path d="M4 16c0-6 7-8 14-7s18-4 18 3-9 7-18 7-14 3-14-3z"/>'],
  ["Miếng mềm", '<ellipse cx="9" cy="14" rx="7" ry="5"/><ellipse cx="22" cy="9" rx="6" ry="5"/><ellipse cx="32" cy="16" rx="6" ry="4.5"/>'],
  ["Nhão", '<path d="M3 19c1-4 5-3 7-7s6-5 9-2 6-3 9 0 1 5 6 5 4 6-1 6-7-1-10 0-7-1-11 0-10 1-9-2z"/>'],
  ["Lỏng", '<ellipse cx="20" cy="18" rx="17" ry="4.5"/><circle cx="14" cy="7" r="2.5"/><circle cx="24" cy="5" r="2"/><circle cx="29" cy="10" r="1.6"/>']
];

let auth, db;
let me = null;                 // {uid, name}
const people = new Map();      // uid -> {uid, name, entries, ready, failed, stops}
let friendsLoaded = false, stopFriends = null;
let selUid = null, selDay = null, view = null;
let pending = null, lastPress = 0, pendingName = "";
let inviteUrl = "", invite = readInvite(), inviteName = null;
const rows = new Map();

function note(msg) { $("notice").textContent = msg || ""; $("notice").hidden = !msg; }
function show(screen) {
  ["loading", "setup", "auth", "app"].forEach(id => { $(id).hidden = id !== screen; });
  $("logout").hidden = screen !== "app";
}
function failed(err) {
  console.error(err);
  note(err && err.code === "permission-denied"
    ? "Máy chủ từ chối lưu. Kiểm tra lại phần Rules của Firestore."
    : "Chưa lưu được. Kiểm tra mạng rồi thử lại.");
}

/* ---------- đăng nhập ---------- */
let mode = "in";
function setMode(m) {
  mode = m;
  $("nameField").hidden = m !== "up";
  $("forgot").hidden = m === "up";
  $("submit").textContent = m === "up" ? "Tạo tài khoản" : "Đăng nhập bằng email";
  $("switch").textContent = m === "up" ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Tạo mới";
  $("password").autocomplete = m === "up" ? "new-password" : "current-password";
  $("authError").textContent = "";
}
function authMessage(err) {
  const m = {
    "auth/invalid-credential": "Email hoặc mật khẩu không đúng.",
    "auth/email-already-in-use": "Email này đã có tài khoản. Hãy chuyển sang đăng nhập.",
    "auth/weak-password": "Mật khẩu cần ít nhất 6 ký tự.",
    "auth/invalid-email": "Email chưa đúng định dạng.",
    "auth/missing-email": "Nhập email trước.",
    "auth/missing-password": "Nhập mật khẩu trước.",
    "auth/too-many-requests": "Thử quá nhiều lần. Đợi vài phút rồi thử lại.",
    "auth/network-request-failed": "Không có mạng. Kiểm tra kết nối rồi thử lại.",
    "auth/popup-blocked": "Trình duyệt chặn cửa sổ đăng nhập. Cho phép cửa sổ bật lên rồi thử lại.",
    "auth/unauthorized-domain": "Tên miền này chưa được thêm vào Authorized domains trong Firebase.",
    "auth/operation-not-allowed": "Cách đăng nhập này chưa được bật trong Firebase."
  };
  return m[err.code] || "Chưa đăng nhập được (" + (err.code || "lỗi không rõ") + ").";
}
function bindAuth() {
  setMode(invite ? "up" : "in");
  if (/FBAN|FBAV|Instagram|Zalo|Line\/|Messenger|; wv\)/i.test(navigator.userAgent)) $("inapp").hidden = false;
  if (invite) $("pitch").textContent = "Bạn được mời chung sổ. Đăng nhập hoặc tạo tài khoản để nhận lời.";
  $("switch").onclick = () => setMode(mode === "in" ? "up" : "in");
  $("google").onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(e => {
    if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") $("authError").textContent = authMessage(e);
  });
  $("form").onsubmit = async ev => {
    ev.preventDefault();
    const email = $("email").value.trim(), password = $("password").value;
    $("authError").textContent = "";
    $("submit").disabled = true;
    try {
      if (mode === "up") {
        pendingName = clip($("name").value);
        if (!pendingName) { $("authError").textContent = "Nhập tên để người ấy nhận ra bạn."; return; }
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(cred.user, { displayName: pendingName });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
      $("password").value = "";
    } catch (e) { pendingName = ""; $("authError").textContent = authMessage(e); }
    finally { $("submit").disabled = false; }
  };
  $("forgot").onclick = async () => {
    try {
      await sendPasswordResetEmail(auth, $("email").value.trim());
      $("authError").textContent = "Nếu email này có tài khoản, bạn sẽ nhận được thư đặt lại mật khẩu (xem cả hộp thư rác).";
    } catch (e) { $("authError").textContent = authMessage(e); }
  };
}
async function logout() {
  $("logout").disabled = true;
  const sent = await Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise(r => setTimeout(() => r(false), 4000))
  ]);
  if (!sent) { $("logout").disabled = false; note("Còn lần chưa gửi lên được. Chờ có mạng rồi đăng xuất."); return; }
  stopAll();
  await signOut(auth);
  await terminate(db);
  await clearIndexedDbPersistence(db).catch(() => {});   // xóa bản lưu tạm trên máy này
  location.reload();
}

/* ---------- dữ liệu ---------- */
function readEntries(snap) {
  const out = [], max = Date.now() + 864e5;
  snap.docs.forEach(d => {
    const map = d.data().e || {};
    Object.keys(map).forEach(id => {
      const x = map[id];
      if (x && Number.isFinite(x.t) && x.t > 0 && x.t < max)
        out.push({ id, month: d.id, t: x.t, k: Number.isInteger(x.k) && x.k >= 1 && x.k <= 7 ? x.k : 0 });
    });
  });
  return out.sort((a, b) => a.t - b.t);
}
function listen(person, tries) {
  person.stops.push(onSnapshot(collection(db, "users", person.uid, "months"), { includeMetadataChanges: true }, snap => {
    person.entries = readEntries(snap);
    if (!snap.metadata.fromCache || !snap.empty) person.ready = true;
    person.failed = false;
    render();
  }, err => {
    console.warn(err);
    if (tries < 3) setTimeout(() => { if (people.get(person.uid) === person) listen(person, tries + 1); }, 1500);
    else { person.failed = true; render(); }
  }));
}
function watch(uid) {
  if (people.has(uid)) return;
  const person = { uid, name: "", entries: [], ready: false, failed: false, stops: [] };
  people.set(uid, person);
  person.stops.push(onSnapshot(doc(db, "users", uid), s => { person.name = clip(s.data() && s.data().name); render(); }, console.warn));
  listen(person, 0);
}
function unwatch(uid) {
  const p = people.get(uid);
  if (!p) return;
  p.stops.forEach(f => f());
  people.delete(uid);
  if (selUid === uid) { selUid = me.uid; selDay = null; }
}
function stopAll() {
  if (stopFriends) stopFriends();
  stopFriends = null; friendsLoaded = false;
  [...people.keys()].forEach(uid => { people.get(uid).stops.forEach(f => f()); people.delete(uid); });
  rows.clear(); $("list").textContent = ""; $("shares").dataset.sig = "";
  closeRate(); inviteUrl = ""; $("link").value = ""; $("sendInvite").disabled = true;
}

const monthRef = key => doc(db, "users", me.uid, "months", key);
function add(t) {
  const id = t.toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  const month = monthKey(new Date(t));
  setDoc(monthRef(month), { e: { [id]: { t, k: 0 } } }, { merge: true }).then(() => note("")).catch(failed);
  return { id, month, t };
}
const setType = (e, k) => updateDoc(monthRef(e.month), new FieldPath("e", e.id, "k"), k).catch(failed);
const remove = e => updateDoc(monthRef(e.month), new FieldPath("e", e.id), deleteField()).catch(failed);

/* ---------- chung sổ ---------- */
function readInvite() {
  const m = location.hash.match(/^#moi=([A-Za-z0-9_-]{1,128})\.([A-Za-z0-9]{8,64})$/);
  return m ? { uid: m[1], code: m[2] } : null;
}
function clearInvite() {
  invite = null; inviteName = null;
  history.replaceState(null, "", location.pathname + location.search);
  $("invite").hidden = true;
}
function newCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(20)), n => abc[n % abc.length]).join("");
}
function setInviteCode(code) {
  inviteUrl = location.origin + location.pathname + "#moi=" + me.uid + "." + code;
  $("link").value = inviteUrl;
  $("sendInvite").disabled = false;
}
async function prepareAccount() {
  const user = me;
  try {
    const profile = doc(db, "users", user.uid);
    const p = await getDoc(profile);
    if (!p.exists() && !p.metadata.fromCache) await setDoc(profile, { name: user.name });
    const secret = doc(db, "users", user.uid, "private", "invite");
    const s = await getDoc(secret);
    let code = s.exists() ? s.data().code : "";
    if (!code) {
      if (s.metadata.fromCache) return;
      code = newCode();
      await setDoc(secret, { code });
    }
    if (me === user) setInviteCode(code);
  } catch (e) { failed(e); }
}
async function renderInvite() {
  const inv = invite;
  if (!inv || !me || !friendsLoaded) { $("invite").hidden = true; return; }
  if (inv.uid === me.uid) {
    $("inviteText").textContent = "Đây là link mời của chính bạn. Hãy gửi nó cho người ấy.";
    $("inviteYes").hidden = true; $("invite").hidden = false; return;
  }
  if (people.has(inv.uid)) { if (!$("inviteYes").disabled) clearInvite(); return; }
  if (inviteName === null) {
    inviteName = "";
    try { const s = await getDoc(doc(db, "users", inv.uid)); inviteName = clip(s.data() && s.data().name); } catch (e) { console.warn(e); }
    if (invite !== inv) return;
  }
  $("inviteText").textContent = (inviteName || "Một người") + " muốn chung sổ với bạn. Đồng ý thì hai bên thấy số lần, giờ đi và loại phân của nhau.";
  $("inviteYes").hidden = false; $("invite").hidden = false;
}
async function acceptInvite() {
  const inv = invite;
  if (!inv) return;
  $("inviteYes").disabled = true;
  const batch = writeBatch(db);
  batch.set(doc(db, "users", inv.uid, "viewers", me.uid), { code: inv.code, at: serverTimestamp() });
  batch.set(doc(db, "users", me.uid, "viewers", inv.uid), { at: serverTimestamp() });
  try {
    await batch.commit();
    clearInvite(); note("Hai bạn đã chung sổ.");
  } catch (e) {
    console.warn(e);
    clearInvite(); note("Link mời sai hoặc đã hết hiệu lực. Xin người ấy gửi link mới.");
  } finally { $("inviteYes").disabled = false; }
}
function rotateCode() {
  const code = newCode();
  setDoc(doc(db, "users", me.uid, "private", "invite"), { code }).catch(e => { failed(e); prepareAccount(); });
  setInviteCode(code);
}
function unlink(uid) {
  const code = newCode();    // đổi mã để người cũ không tự vào lại được
  const batch = writeBatch(db);
  batch.delete(doc(db, "users", me.uid, "viewers", uid));
  batch.delete(doc(db, "users", uid, "viewers", me.uid));
  batch.set(doc(db, "users", me.uid, "private", "invite"), { code });
  batch.commit().catch(e => { failed(e); prepareAccount(); });
  setInviteCode(code);
}

/* ---------- vẽ ---------- */
function summary(entries) {
  const now = new Date(), today = dayKey(now), by = {};
  entries.forEach(e => { const k = dayKey(new Date(e.t)); by[k] = (by[k] || 0) + 1; });
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let streak = 0;
  if (!by[today]) d.setDate(d.getDate() - 1);
  while (by[dayKey(d)]) { streak++; d.setDate(d.getDate() - 1); }
  return {
    by, streak, today: by[today] || 0, total: entries.length, last: entries[entries.length - 1],
    week: entries.filter(e => e.t >= weekStart).length,
    month: entries.filter(e => monthKey(new Date(e.t)) === monthKey(now)).length
  };
}
function ago(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return "vừa xong";
  if (m < 60) return m + " phút trước";
  if (m < 1440) return Math.floor(m / 60) + " giờ trước";
  return Math.floor(m / 1440) + " ngày trước";
}
const nameOf = p => p.uid === me.uid ? "Bạn" : p.name || "Người ấy";
function render() {
  if (!me || !people.has(me.uid)) return;
  const mine = people.get(me.uid), m = summary(mine.entries), show_ = v => mine.ready ? v : "–";
  $("who").textContent = "Xin chào, " + (mine.name || me.name);
  if ($("todayN").textContent !== String(show_(m.today))) $("todayN").textContent = show_(m.today);
  $("last").textContent = !mine.ready ? "Đang tải sổ…" : m.last ? "Lần gần nhất: " + ago(m.last.t) : "Chưa có lần nào. Đi xong thì bấm nút vàng.";

  if (!people.has(selUid)) selUid = me.uid;
  renderPeople();
  renderShares();

  const sel = people.get(selUid), s = summary(sel.entries), val = v => sel.ready ? v : "–";
  $("viewing").textContent = sel.uid === me.uid ? "Sổ của bạn" : "Sổ của " + nameOf(sel);
  $("sWeek").textContent = val(s.week); $("sMonth").textContent = val(s.month);
  $("sStreak").textContent = val(s.streak); $("sTotal").textContent = val(s.total);
  $("backBox").hidden = sel.uid !== me.uid;
  renderDiagnosis(sel);
  renderWall(s.by);
  renderList(sel);
}
function renderDiagnosis(person) {
  $("diagTitle").textContent = person.uid === me.uid ? "Chẩn đoán của bạn" : "Chẩn đoán của " + nameOf(person);
  $("diag").hidden = !person.ready;
  if (!person.ready) return;
  const d = diagnose(person.entries);
  $("diag").dataset.level = d.level;
  $("verdict").textContent = d.title;
  $("shapeTitle").textContent = d.shape.title; $("shapeDetail").textContent = d.shape.detail;
  $("freqTitle").textContent = d.frequency.title; $("freqDetail").textContent = d.frequency.detail;
  [...$("dist").children].forEach((cell, i) => {
    cell.querySelector("b").textContent = d.byType[i];
    cell.setAttribute("aria-label", "Loại " + (i + 1) + ", " + TYPES[i][0] + ": " + d.byType[i] + " lần");
  });
  const fill = (id, lines) => { $(id).textContent = ""; lines.forEach(t => $(id).appendChild(el("li", "", t))); };
  fill("diagNotes", d.notes);
  fill("advice", d.advice);
  $("adviceBox").hidden = !d.advice.length;
}
function renderPeople() {
  const box = $("people");
  const focused = document.activeElement && document.activeElement.dataset.uid;
  box.textContent = "";
  const all = [people.get(me.uid), ...[...people.values()].filter(p => p.uid !== me.uid)];
  all.forEach(p => {
    const s = summary(p.entries);
    const b = el("button", "person"); b.type = "button"; b.dataset.uid = p.uid;
    b.setAttribute("aria-pressed", String(p.uid === selUid));
    b.append(
      el("span", "who", nameOf(p)),
      el("span", "big", p.ready ? String(s.today) : "–"),
      el("small", "", "lần hôm nay"),
      el("small", "", "7 ngày qua: " + (p.ready ? s.week : "–")),
      el("small", "", p.failed ? "Chưa xem được" : !p.ready ? "Đang tải…" : s.last ? ago(s.last.t) : "chưa ghi lần nào")
    );
    box.appendChild(b);
    if (focused === p.uid) b.focus();
  });
}
function renderShares() {
  const friends = [...people.values()].filter(p => p.uid !== me.uid);
  const sig = JSON.stringify(friends.map(p => [p.uid, p.name]));
  const box = $("shares");
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig; box.textContent = "";
  if (!friends.length) box.appendChild(el("p", "sub", "Chưa chung sổ với ai."));
  friends.forEach(p => {
    const row = el("div", "share"), btn = el("button", "", "Ngừng chia sẻ");
    let timer = 0;
    btn.type = "button";
    btn.onclick = () => {
      if (!timer) { btn.textContent = "Ngừng thật?"; timer = setTimeout(() => { timer = 0; btn.textContent = "Ngừng chia sẻ"; }, 3000); return; }
      clearTimeout(timer); unlink(p.uid);
    };
    row.append(el("span", "", nameOf(p)), btn);
    box.appendChild(row);
  });
}
function renderWall(by) {
  const now = new Date(), today = dayKey(now), shown = view || monthKey(now);
  const y = +shown.slice(0, 4), mo = +shown.slice(5, 7) - 1, chosen = selDay || today;
  $("monthTitle").textContent = "Tháng " + (mo + 1) + ", " + y;
  $("next").disabled = shown >= monthKey(now);
  const focused = document.activeElement && document.activeElement.dataset.day;
  const g = $("grid"); g.textContent = "";
  ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].forEach(n => g.appendChild(el("span", "dow", n)));
  const lead = (new Date(y, mo, 1).getDay() + 6) % 7, len = new Date(y, mo + 1, 0).getDate();
  for (let i = 0; i < lead; i++) g.appendChild(el("span"));
  for (let day = 1; day <= len; day++) {
    const key = shown + "-" + pad(day), c = by[key] || 0;
    const b = el("button", "day" + (c ? " l" + Math.min(c, 3) : "") + (key === today ? " today" : ""));
    b.type = "button"; b.dataset.day = key; b.disabled = key > today;
    b.setAttribute("aria-pressed", String(key === chosen));
    b.setAttribute("aria-label", day + "/" + (mo + 1) + ": " + c + " lần");
    b.append(el("small", "", String(day)), el("b", "", c ? String(c) : ""));
    g.appendChild(b);
    if (focused === key) b.focus();
  }
}
function makeRow(editable) {
  const li = el("li", editable ? "" : "readonly"), time = el("time");
  if (!editable) {
    const kind = el("span");
    li.append(time, kind);
    return { li, time, kind };
  }
  const sel = el("select"), del = el("button", "", "Xóa"), row = { li, time, sel, del, e: null, timer: 0 };
  sel.setAttribute("aria-label", "Loại phân");
  ["Chưa chọn loại", ...TYPES.map((t, i) => "Loại " + (i + 1) + ": " + t[0])].forEach((label, i) => {
    const o = el("option", "", label); o.value = i; sel.appendChild(o);
  });
  del.type = "button";
  sel.onchange = () => setType(row.e, +sel.value);
  del.onclick = () => {
    if (!row.timer) { del.textContent = "Xóa thật?"; row.timer = setTimeout(() => { row.timer = 0; del.textContent = "Xóa"; }, 3000); return; }
    clearTimeout(row.timer); row.timer = 0; del.textContent = "Xóa";
    if (pending && pending.id === row.e.id) closeRate();
    remove(row.e);
  };
  li.append(time, sel, del);
  return row;
}
function renderList(person) {
  const today = dayKey(new Date()), chosen = selDay || today, editable = person.uid === me.uid;
  const [y, m, d] = chosen.split("-");
  $("dayTitle").textContent = chosen === today ? "Hôm nay" : "Ngày " + +d + "/" + +m + "/" + y;
  const list = person.entries.filter(e => dayKey(new Date(e.t)) === chosen).reverse();
  const keep = new Set(list.map(e => person.uid + e.id));
  rows.forEach((r, key) => { if (!keep.has(key)) { r.li.remove(); rows.delete(key); } });
  const ul = $("list");
  list.forEach((e, i) => {
    let r = rows.get(person.uid + e.id);
    if (!r) { r = makeRow(editable); rows.set(person.uid + e.id, r); }
    r.e = e; r.time.textContent = clock(e.t);
    if (!editable) r.kind.textContent = e.k ? "Loại " + e.k + ": " + TYPES[e.k - 1][0] : "Chưa chọn loại";
    else if (document.activeElement !== r.sel) r.sel.value = String(e.k);
    if (ul.children[i] !== r.li) ul.insertBefore(r.li, ul.children[i] || null);
  });
  $("empty").textContent = list.length || !person.ready ? "" : "Không có lần nào trong ngày này.";
}

/* ---------- thao tác ---------- */
function closeRate() { pending = null; $("rate").hidden = true; }
const icon = i => '<svg viewBox="0 0 40 24" fill="currentColor" aria-hidden="true">' + TYPES[i][1] + "</svg>";
function bindApp() {
  TYPES.forEach((t, i) => {
    const cell = el("div"); cell.setAttribute("role", "listitem");
    cell.innerHTML = icon(i);
    cell.append(el("b", "", "0"), el("small", "", "loại " + (i + 1)));
    $("dist").appendChild(cell);
  });
  TYPES.forEach((t, i) => {
    const b = el("button"); b.type = "button"; b.setAttribute("aria-pressed", "false");
    b.innerHTML = icon(i);
    b.appendChild(document.createTextNode((i + 1) + ". " + t[0]));
    b.onclick = () => {
      if (!pending) return;
      [...$("bristol").children].forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      setType(pending, i + 1);
    };
    $("bristol").appendChild(b);
  });
  $("go").onclick = () => {
    if (Date.now() - lastPress < 1200) return;
    lastPress = Date.now();
    selUid = me.uid; selDay = null; view = null;
    pending = add(Date.now());
    [...$("bristol").children].forEach(x => x.setAttribute("aria-pressed", "false"));
    $("rateMsg").textContent = "Đã ghi lúc " + clock(pending.t) + (navigator.onLine ? "" : " (sẽ gửi lên khi có mạng)") + ". Lần này loại nào?";
    $("rate").hidden = false;
    const plus = el("span", "plus", "+1"); $("go").appendChild(plus); setTimeout(() => plus.remove(), 900);
    const n = $("todayN"); n.classList.remove("bump"); void n.offsetWidth; n.classList.add("bump");
    render();
  };
  $("undo").onclick = () => { if (pending) { remove(pending); closeRate(); } };
  $("done").onclick = closeRate;
  $("people").onclick = ev => {
    const b = ev.target.closest("button[data-uid]");
    if (b) { selUid = b.dataset.uid; selDay = null; view = null; render(); }
  };
  $("grid").onclick = ev => {
    const b = ev.target.closest("button[data-day]");
    if (b) { selDay = b.dataset.day === dayKey(new Date()) ? null : b.dataset.day; render(); }
  };
  const shift = step => {
    const v = view || monthKey(new Date());
    view = monthKey(new Date(+v.slice(0, 4), +v.slice(5, 7) - 1 + step, 1));
    render();
  };
  $("prev").onclick = () => shift(-1);
  $("next").onclick = () => shift(1);
  $("addBack").onclick = () => {
    const t = new Date($("back").value).getTime();
    if (!Number.isFinite(t)) return note("Chọn ngày và giờ trước khi ghi bù.");
    if (t > Date.now()) return note("Thời điểm này chưa tới. Chọn một giờ đã qua.");
    if (t < new Date(2000, 0, 1).getTime()) return note("Kiểm tra lại năm: chỉ ghi bù được từ năm 2000 trở đi.");
    add(t);
    $("back").value = ""; note("Đã ghi bù.");
    selDay = dayKey(new Date(t)); view = monthKey(new Date(t));
    render();
  };
  $("sendInvite").onclick = async () => {
    const data = { title: "Sổ đi ỉa", text: "Chung sổ đi ỉa với mình nhé", url: inviteUrl };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(inviteUrl); note("Đã chép link mời. Dán vào tin nhắn gửi người ấy."); }
    } catch (e) {
      if (e.name !== "AbortError") { $("link").select(); note("Hãy giữ vào ô link bên dưới để chép."); }
    }
  };
  $("newCode").onclick = () => { rotateCode(); note("Đã đổi link mời."); };
  $("inviteYes").onclick = acceptInvite;
  $("inviteNo").onclick = clearInvite;
  $("logout").onclick = logout;
}

/* ---------- khởi động ---------- */
function start() {
  if (!firebaseConfig) return show("setup");
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (firebaseConfig.useEmulator) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  bindAuth();
  bindApp();
  onAuthStateChanged(auth, user => {
    stopAll();
    note("");
    if (!user) { me = null; $("who").textContent = ""; show("auth"); return; }
    me = { uid: user.uid, name: clip(pendingName || user.displayName || (user.email || "").split("@")[0]) || "Bạn" };
    selUid = me.uid; selDay = null; view = null;
    watch(me.uid);
    stopFriends = onSnapshot(collection(db, "users", me.uid, "viewers"), { includeMetadataChanges: true }, snap => {
      // chỉ theo dõi sau khi máy chủ đã nhận, để luật bảo mật cho phép đọc
      const ids = new Set(snap.docs.filter(d => !d.metadata.hasPendingWrites && d.id !== me.uid).map(d => d.id));
      ids.forEach(watch);
      [...people.keys()].forEach(uid => { if (uid !== me.uid && !ids.has(uid)) unwatch(uid); });
      friendsLoaded = true;
      render();
      renderInvite();
    }, failed);
    show("app");
    render();
    prepareAccount();
  });
  window.addEventListener("hashchange", () => { const next = readInvite(); if (next) { invite = next; inviteName = null; renderInvite(); } });
  setInterval(render, 30000);
}
start();
