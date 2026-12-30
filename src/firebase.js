import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { getFirestore, doc, setDoc, updateDoc, collection, onSnapshot } from "firebase/firestore";

const app = initializeApp({
  apiKey: "AIzaSyBvPy2oZwQR45ybUq3NQb025MYnXC4ONoo",
  authDomain: "your-grill-guy.firebaseapp.com",
  projectId: "your-grill-guy",
  storageBucket: "your-grill-guy.firebasestorage.app",
  messagingSenderId: "18972311765",
  appId: "1:18972311765:web:829b68c679c2bcf659e25c",
});
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();
provider.addScope("https://www.googleapis.com/auth/drive.file");

let token = null;
// Must be the first await in a button handler so the phone allows the popup.
export async function getToken() {
  if (token) return token;
  const r = await signInWithPopup(auth, provider);
  token = GoogleAuthProvider.credentialFromResult(r).accessToken;
  return token;
}

async function dfetch(path, opts = {}) {
  const r = await fetch("https://www.googleapis.com" + path, {
    ...opts, headers: { Authorization: "Bearer " + token, ...(opts.headers || {}) },
  });
  if (r.status === 401) { token = null; throw new Error("expired"); }
  if (!r.ok) throw new Error("Drive " + r.status);
  return r.json();
}
const FIELDS = "?fields=id,webViewLink";
const makeFolder = (name, parent) => dfetch("/drive/v3/files" + FIELDS, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: parent ? [parent] : undefined }),
});
async function rootFolder() {
  const q = encodeURIComponent("name='Your Grill Guy Jobs' and mimeType='application/vnd.google-apps.folder' and trashed=false");
  const f = await dfetch("/drive/v3/files?q=" + q + "&fields=files(id)");
  return f.files[0]?.id || (await makeFolder("Your Grill Guy Jobs")).id;
}
async function upload(blob, name, parent) {
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify({ name, parents: [parent] })], { type: "application/json" }));
  form.append("file", blob);
  return dfetch("/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink", { method: "POST", body: form });
}

// Uploads every photo/video to Drive: Your Grill Guy Jobs / <Client - CODE> / <Phase> /
export async function uploadJobToDrive(job, CHECKLIST, PHASES, onProgress) {
  await getToken();
  const client = await makeFolder(job.clientName + " - " + job.code, await rootFolder());
  const links = {};
  const jobs = [];
  PHASES.forEach(p => CHECKLIST[p].forEach(i => {
    const m = job.media?.[i.id];
    if (m?.primary) jobs.push({ p, i, files: [m.primary, ...(m.extras || [])] });
  }));
  const total = jobs.reduce((n, j) => n + j.files.length, 0);
  let n = 0;
  const phaseFolders = {};
  for (const { p, i, files } of jobs) {
    phaseFolders[p] = phaseFolders[p] || (await makeFolder(p[0] + p.slice(1).toLowerCase(), client.id)).id;
    links[i.id] = { primary: "", extras: [] };
    for (let k = 0; k < files.length; k++) {
      const blob = await (await fetch(files[k].url)).blob();
      const ext = (blob.type.split("/")[1] || "jpg").split(";")[0];
      const name = i.section + " - " + i.label + (k ? " (extra " + k + ")" : "") + "." + ext;
      const up = await upload(blob, name.replace(/[\/\\]/g, "-"), phaseFolders[p]);
      if (k === 0) links[i.id].primary = up.webViewLink; else links[i.id].extras.push(up.webViewLink);
      onProgress?.(++n, total);
    }
  }
  return { folderUrl: client.webViewLink, links };
}

export async function saveJob(job, links, folderUrl) {
  const media = {};
  Object.entries(job.media || {}).forEach(([k, m]) => {
    if (m.primary) media[k] = {
      primary: { type: m.primary.type, note: m.primary.note || "", link: links[k]?.primary || "" },
      extras: links[k]?.extras || [],
    };
  });
  await setDoc(doc(db, "jobs", job.code), {
    code: job.code, clientName: job.clientName, address: job.address || "", techName: job.techName,
    date: job.date, status: job.status, createdAt: job.createdAt || Date.now(), driveUrl: folderUrl, media,
    deficiencies: (job.deficiencies || []).map(d => ({ tag: d.tag, note: d.note || "", critical: !!d.critical, itemLabel: d.itemLabel })),
  });
}
export const setStatus = (code, status) => updateDoc(doc(db, "jobs", code), { status });
export const watchJobs = (cb, onErr) => onSnapshot(collection(db, "jobs"), s => cb(s.docs.map(d => d.data())), onErr);
