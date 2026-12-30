import { useState, useRef, useEffect } from "react";
import { getToken, uploadJobToDrive, saveJob, setStatus, watchJobs } from "./firebase";

// ─── COLORS ───────────────────────────────────────────────────────────────────
const RED     = "#cc2222";
const GREEN   = "#22aa55";
const YELLOW  = "#ffaa22";
const BLACK   = "#0a0a0a";
const DARK    = "#1a1a1a";
const STEEL   = "#2a2a2a";
const BORDER  = "#444444";
const WHITE   = "#f5f5f5";
const GREY    = "#888888";
const LGREY   = "#cccccc";
const BLUE    = "#2266cc";

// ─── CHECKLIST ────────────────────────────────────────────────────────────────
const PHASES = ["BEFORE","PROGRESS","AFTER","FINAL"];

const CHECKLIST = {
  BEFORE: [
    // OVERALL SETUP — new order: address, wide shot, brand/serial
    { id:"b1",  section:"Overall Setup",     label:"Address / house number",                   type:"photo", required:true  },
    { id:"b2",  section:"Overall Setup",     label:"Full wide shot of grill area",              type:"photo", required:true  },
    { id:"b3",  section:"Overall Setup",     label:"Grill brand logo, model & serial number",   type:"photo", required:true  },
    // THE GRILL
    { id:"b4",  section:"The Grill",         label:"Grill exterior — front",                   type:"photo", required:true  },
    { id:"b5",  section:"The Grill",         label:"Grill exterior — sides / back",             type:"photo", required:true  },
    { id:"b6",  section:"The Grill",         label:"Lid open — grates visible",                type:"photo", required:true  },
    { id:"b7",  section:"The Grill",         label:"Burners — top view",                       type:"photo", required:true  },
    { id:"b8",  section:"The Grill",         label:"Grease tray / drip pan",                   type:"photo", required:true  },
    { id:"b9",  section:"The Grill",         label:"Firebox interior",                         type:"photo", required:true  },
    { id:"b10", section:"The Grill",         label:"Ignition system & knobs",                  type:"photo", required:true  },
    // GRATES & INTERNALS
    { id:"b11", section:"Grates & Internals",label:"Close-up of grates — buildup / condition", type:"photo", required:true  },
    { id:"b12", section:"Grates & Internals",label:"Heat shields / flame tamers",              type:"photo", required:true  },
    { id:"b13", section:"Grates & Internals",label:"Firebox walls — grease buildup",           type:"photo", required:true  },
    // OUTDOOR KITCHEN
    { id:"b14", section:"Outdoor Kitchen",   label:"Countertops — full view",                  type:"photo", required:false },
    { id:"b15", section:"Outdoor Kitchen",   label:"Cabinet fronts & handles",                 type:"photo", required:false },
    { id:"b16", section:"Outdoor Kitchen",   label:"Side burners (if present)",                type:"photo", required:false },
    { id:"b17", section:"Outdoor Kitchen",   label:"Sink area (if present)",                   type:"photo", required:false },
    // SURROUNDING AREA
    { id:"b18", section:"Surrounding Area",  label:"Floor / deck beneath grill",               type:"photo", required:false },
    { id:"b19", section:"Surrounding Area",  label:"Nearby walls / backsplash",                type:"photo", required:false },
    { id:"b20", section:"Surrounding Area",  label:"Overhead structure / vent hood",           type:"photo", required:false },
  ],
  PROGRESS: [
    { id:"p1", section:"Service Progress", label:"Grates soaking in degreaser",         type:"photo", required:false },
    { id:"p2", section:"Service Progress", label:"Burners removed & laid out",           type:"photo", required:false },
    { id:"p3", section:"Service Progress", label:"Firebox mid-clean",                    type:"photo", required:false },
    { id:"p4", section:"Service Progress", label:"Grease trap emptied — show contents", type:"photo", required:false },
  ],
  AFTER: [
    { id:"a1",  section:"Overall Setup",     label:"Full wide shot — completed area",   type:"photo", required:true  },
    { id:"a2",  section:"The Grill",         label:"Grill exterior front — clean",      type:"photo", required:true  },
    { id:"a3",  section:"The Grill",         label:"Lid open — clean grates",           type:"photo", required:true  },
    { id:"a4",  section:"The Grill",         label:"Burners reinstalled — clean",       type:"photo", required:true  },
    { id:"a5",  section:"The Grill",         label:"Clean grease tray",                 type:"photo", required:true  },
    { id:"a6",  section:"The Grill",         label:"Clean firebox interior",            type:"photo", required:true  },
    { id:"a7",  section:"The Grill",         label:"Knobs & control panel wiped",       type:"photo", required:true  },
    { id:"a8",  section:"Grates & Internals",label:"Close-up clean grates",            type:"photo", required:true  },
    { id:"a9",  section:"Grates & Internals",label:"Heat shields reinstalled",         type:"photo", required:true  },
    { id:"a10", section:"Grates & Internals",label:"Interior walls — clean",           type:"photo", required:true  },
    { id:"a11", section:"Outdoor Kitchen",   label:"Countertops polished",             type:"photo", required:false },
    { id:"a12", section:"Outdoor Kitchen",   label:"Cabinet fronts cleaned",           type:"photo", required:false },
    { id:"a13", section:"Outdoor Kitchen",   label:"Side burners cleaned",             type:"photo", required:false },
    { id:"a14", section:"Surrounding Area",  label:"Floor / deck cleaned up",          type:"photo", required:false },
    { id:"a15", section:"Surrounding Area",  label:"Walls / backsplash wiped",         type:"photo", required:false },
  ],
  FINAL: [
    { id:"f1", section:"Final Videos", label:"Grill ignition — all burners lighting",       type:"video", required:true },
    { id:"f2", section:"Final Videos", label:"Full walkaround — completed outdoor kitchen", type:"video", required:true },
    { id:"f3", section:"Final Shot",   label:"Glamour shot — full outdoor kitchen",         type:"photo", required:true },
  ],
};

const DEF_TAGS = ["Rust","Crack","Not Igniting","Grease Buildup","Pest Evidence","Damaged Part","Other"];

// ─── UTILS ────────────────────────────────────────────────────────────────────
function genCode(name) {
  const tag = (name||"JOB").trim().toUpperCase().replace(/[^A-Z]/g,"").slice(0,4) || "JOB";
  const n   = new Date();
  const d   = `${String(n.getMonth()+1).padStart(2,"0")}${String(n.getDate()).padStart(2,"0")}${String(n.getFullYear()).slice(2)}`;
  return `${tag}-${d}-${Math.floor(Math.random()*90+10)}`;
}

function jobProgress(job) {
  let done=0, total=0;
  PHASES.forEach(p => CHECKLIST[p].forEach(i => {
    total++;
    if (job.media?.[i.id]?.primary) done++;
  }));
  return { done, total };
}

// ─── LOGO — fixed pixel values, no math ──────────────────────────────────────
function Logo({ large }) {
  if (large) return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:14 }}>
      <div style={{ fontSize:60, lineHeight:1 }}>🔥</div>
      <div style={{
        background: BLACK,
        border: "4px solid "+RED,
        borderRadius: 14,
        padding: "18px 48px",
        textAlign: "center",
        boxShadow: "0 0 0 2px "+BLACK+", 0 0 0 7px #333",
      }}>
        <div style={{ fontSize:16, color:GREY, fontFamily:"'Oswald',sans-serif", letterSpacing:9, lineHeight:1, marginBottom:6 }}>YOUR</div>
        <div style={{ fontSize:52, color:WHITE, fontFamily:"'Oswald',sans-serif", fontWeight:700, letterSpacing:7, lineHeight:1 }}>GRILL GUY</div>
        <div style={{ height:4, background:RED, margin:"10px 0 7px" }} />
        <div style={{ fontSize:13, color:GREY, fontFamily:"'Oswald',sans-serif", letterSpacing:6, textTransform:"uppercase" }}>FIELD SERVICE</div>
      </div>
    </div>
  );
  // small version for header area (not currently used but available)
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
      <div style={{ fontSize:22, lineHeight:1 }}>🔥</div>
      <div style={{
        background: BLACK, border: "2px solid "+RED, borderRadius:8,
        padding:"6px 14px", textAlign:"center",
      }}>
        <div style={{ fontSize:9, color:GREY, fontFamily:"'Oswald',sans-serif", letterSpacing:5, lineHeight:1 }}>YOUR</div>
        <div style={{ fontSize:20, color:WHITE, fontFamily:"'Oswald',sans-serif", fontWeight:700, letterSpacing:4, lineHeight:1 }}>GRILL GUY</div>
        <div style={{ height:2, background:RED, margin:"3px 0 3px" }} />
        <div style={{ fontSize:8, color:GREY, fontFamily:"'Oswald',sans-serif", letterSpacing:4 }}>FIELD SERVICE</div>
      </div>
    </div>
  );
}

// ─── SHARED UI — ALL locked to same width/font ────────────────────────────────

// Every screen uses this wrapper — max 480px, centred, consistent
function Page({ children, bg }) {
  return (
    <div style={{
      minHeight: "100vh",
      background: bg || BLACK,
      color: WHITE,
      fontFamily: "'Oswald','Helvetica Neue',sans-serif",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@400;600;700&display=swap');
        *, *::before, *::after { box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
        body { margin:0; padding:0; background:#0a0a0a; }
        input::placeholder { color:#555; font-family:'Oswald',sans-serif; }
        button { font-family:'Oswald',sans-serif; touch-action:manipulation; }
      `}</style>
      <div style={{ maxWidth:480, margin:"0 auto", minHeight:"100vh", background: bg || BLACK, position:"relative" }}>
        {children}
      </div>
    </div>
  );
}

// Sticky top header — identical across all screens
function Header({ title, sub, onBack, rightLabel, onRight }) {
  return (
    <div style={{
      position: "sticky", top:0, zIndex:50,
      display: "flex", alignItems:"center",
      padding: "16px 18px",
      background: DARK,
      borderBottom: "4px solid "+RED,
      width: "100%",
    }}>
      {onBack && (
        <button onClick={onBack} style={{
          background:"none", border:"none", color:WHITE,
          fontSize:34, lineHeight:1, cursor:"pointer",
          padding:"0 14px 0 0", minWidth:52, minHeight:52,
          display:"flex", alignItems:"center",
        }}>←</button>
      )}
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{
          fontSize:22, fontWeight:700, letterSpacing:2,
          color:WHITE, textTransform:"uppercase", lineHeight:1.2,
          overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
        }}>{title}</div>
        {sub && <div style={{ fontSize:14, color:GREY, fontFamily:"monospace", marginTop:4 }}>{sub}</div>}
      </div>
      {rightLabel && (
        <button onClick={onRight} style={{
          background:"none",
          border:"2px solid "+RED,
          color:RED,
          fontSize:15, fontWeight:700, letterSpacing:1,
          padding:"10px 18px", borderRadius:10,
          cursor:"pointer", minHeight:50, marginLeft:12, flexShrink:0,
        }}>{rightLabel}</button>
      )}
    </div>
  );
}

// Big full-width button
function BigBtn({ label, onClick, bg, fg, border }) {
  const [pressed, setPressed] = useState(false);
  const bgColor  = bg     || RED;
  const fgColor  = fg     || WHITE;
  const bdColor  = border || bgColor;
  return (
    <button
      onClick={onClick}
      onPointerDown={()=>setPressed(true)}
      onPointerUp={()=>setPressed(false)}
      onPointerLeave={()=>setPressed(false)}
      style={{
        width:"100%", padding:"20px 16px",
        borderRadius:14, fontSize:20, fontWeight:700,
        letterSpacing:2, cursor:"pointer", minHeight:66, lineHeight:1,
        background: pressed ? bgColor+"aa" : bgColor,
        color: fgColor,
        border: "2px solid "+bdColor,
        transition:"background 0.1s",
      }}
    >{label}</button>
  );
}

// Small action button — used for Shoot and Flag
function SmBtn({ label, onClick, bg, fg }) {
  const [pressed, setPressed] = useState(false);
  return (
    <button
      onClick={onClick}
      onPointerDown={()=>setPressed(true)}
      onPointerUp={()=>setPressed(false)}
      onPointerLeave={()=>setPressed(false)}
      style={{
        padding:"12px 16px", borderRadius:10,
        fontSize:16, fontWeight:700, letterSpacing:1,
        background: pressed ? bg+"99" : bg,
        color: fg || WHITE,
        border:"none", cursor:"pointer",
        minHeight:50, minWidth:90, whiteSpace:"nowrap",
      }}
    >{label}</button>
  );
}

function TextInput({ value, onChange, placeholder, type, onKey, autoFocus }) {
  return (
    <input
      type={type||"text"}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      onKeyDown={onKey}
      autoFocus={autoFocus}
      style={{
        width:"100%", padding:"18px 16px",
        borderRadius:12, fontSize:19,
        background:STEEL, color:WHITE,
        border:"2px solid "+BORDER,
        outline:"none", fontFamily:"'Oswald',sans-serif",
        minHeight:60,
      }}
    />
  );
}

function FieldLabel({ text }) {
  return (
    <div style={{
      fontSize:15, color:GREY, letterSpacing:2,
      textTransform:"uppercase", marginBottom:10,
      fontFamily:"'Oswald',sans-serif", fontWeight:600,
    }}>{text}</div>
  );
}

// Bottom sheet modal
function BottomSheet({ children, onClose }) {
  return (
    <div
      style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.92)", zIndex:100, display:"flex", alignItems:"flex-end", justifyContent:"center" }}
      onClick={onClose}
    >
      <div
        style={{ background:DARK, borderRadius:"24px 24px 0 0", width:"100%", maxWidth:480, maxHeight:"93vh", overflowY:"auto", border:"2px solid "+BORDER, borderBottom:"none" }}
        onClick={e=>e.stopPropagation()}
      >
        <div style={{ width:52, height:5, background:BORDER, borderRadius:3, margin:"14px auto 4px" }} />
        {children}
      </div>
    </div>
  );
}

function StatusPill({ status }) {
  const map = {
    inProgress: [RED,   "IN PROGRESS"],
    pending:    [YELLOW,"PENDING REVIEW"],
    approved:   [GREEN, "APPROVED"],
  };
  const [c,l] = map[status] || [GREY, status];
  return (
    <div style={{
      fontSize:12, fontWeight:700, color:c,
      background:c+"22", padding:"6px 14px",
      borderRadius:20, letterSpacing:1,
      border:"1px solid "+c+"66", whiteSpace:"nowrap",
    }}>{l}</div>
  );
}

function Snack({ msg, color }) {
  return (
    <div style={{
      position:"fixed", top:82, left:"50%", transform:"translateX(-50%)",
      background:color||GREEN,
      color: (color===YELLOW) ? BLACK : WHITE,
      padding:"14px 30px", borderRadius:30,
      fontSize:18, fontWeight:700, letterSpacing:1,
      zIndex:300, boxShadow:"0 4px 28px rgba(0,0,0,0.8)",
      whiteSpace:"nowrap", pointerEvents:"none",
    }}>{msg}</div>
  );
}

function ProgressBar({ done, total, color }) {
  const pct = total ? Math.round((done/total)*100) : 0;
  const c   = color || (pct===100 ? GREEN : RED);
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", fontSize:16, color:GREY, marginBottom:7 }}>
        <span>{done}/{total} captured</span>
        <span style={{ fontWeight:700, color:c }}>{pct}%</span>
      </div>
      <div style={{ background:STEEL, borderRadius:8, height:12, overflow:"hidden" }}>
        <div style={{ width:pct+"%", height:"100%", background:c, borderRadius:8, transition:"width 0.4s" }} />
      </div>
    </div>
  );
}

// Pinned bottom bar
function BottomBar({ children }) {
  return (
    <div style={{
      position:"fixed", bottom:0, left:0, right:0, zIndex:40,
      background:BLACK, borderTop:"2px solid "+BORDER,
      padding:"14px 18px",
      display:"flex", justifyContent:"center",
    }}>
      <div style={{ width:"100%", maxWidth:480 }}>{children}</div>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen]       = useState("home");
  const [techName, setTechName]   = useState("");
  const [jobs, setJobs]           = useState([]);
  const [activeJob, setActiveJob] = useState(null);
  const [phase, setPhase]         = useState("BEFORE");
  const [reviewJob, setReviewJob] = useState(null);
  const [reportJob, setReportJob] = useState(null);
  const [newName, setNewName]     = useState("");
  const [newAddr, setNewAddr]     = useState("");
  const [snack, setSnack]         = useState(null);

  const toast = (msg, color) => { setSnack({msg,color}); setTimeout(()=>setSnack(null),2500); };

  const patch = (code, fn) => {
    setJobs(p => p.map(j => j.code===code ? fn(j) : j));
    setActiveJob(p => p?.code===code ? fn(p) : p);
    setReviewJob(p => p?.code===code ? fn(p) : p);
  };

  const [cloud, setCloud] = useState([]);
  useEffect(() => {
    if (screen !== "admin") return;
    return watchJobs(setCloud, () => toast("Couldn't load jobs", RED));
  }, [screen]);
  const enterAdmin = async () => {
    try { await getToken(); setScreen("admin"); } catch (e) { toast("Google sign-in failed", RED); }
  };
  const submitJob = async () => {
    const job = reviewJob;
    try {
      await getToken();
      toast("Uploading…", YELLOW);
      const { folderUrl, links } = await uploadJobToDrive(job, CHECKLIST, PHASES, (n, t) => toast("Uploading " + n + "/" + t + "…", YELLOW));
      const done = { ...job, status: "pending" };
      await saveJob(done, links, folderUrl);
      patch(job.code, j => ({ ...j, status: "pending", driveUrl: folderUrl }));
      toast("✓ Submitted for review");
      setScreen("shift");
    } catch (e) {
      console.error(e);
      toast(e.message === "expired" ? "Sign-in expired — tap Submit again" : "Upload failed — tap Submit to retry", RED);
    }
  };

  const openJob = job => { setActiveJob(job); setPhase("BEFORE"); setScreen("checklist"); };

  // ── HOME ──────────────────────────────────────────────────────────────────
  if (screen==="home") return (
    <Page>
      {snack && <Snack msg={snack.msg} color={snack.color} />}
      <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", minHeight:"100vh", gap:40, padding:32 }}>
        <Logo large />
        <div style={{ width:"100%", maxWidth:420 }}>
          <FieldLabel text="Technician Name" />
          <TextInput
            value={techName}
            onChange={e=>setTechName(e.target.value)}
            placeholder="Your full name"
            autoFocus
            onKey={e=>{ if(e.key==="Enter") techName.trim() ? setScreen("shift") : toast("Enter your name first",RED); }}
          />
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:16, width:"100%", maxWidth:420 }}>
          <BigBtn label="🔥  START SHIFT" onClick={()=>techName.trim()?setScreen("shift"):toast("Enter your name first",RED)} />
          <BigBtn label="🔧  ADMIN DASHBOARD" onClick={()=>setScreen("adminLogin")} bg={STEEL} border={BORDER} />
        </div>
        <div style={{ fontSize:13, color:"#333", letterSpacing:3, fontFamily:"monospace" }}>YOUR GRILL GUY · FIELD v1.1</div>
      </div>
    </Page>
  );

  // ── SHIFT DASHBOARD ───────────────────────────────────────────────────────
  if (screen==="shift") return (
    <Page>
      {snack && <Snack msg={snack.msg} color={snack.color} />}
      <Header title={techName+"'s Shift"} onBack={()=>setScreen("home")} rightLabel="ADMIN" onRight={()=>setScreen("adminLogin")} />
      <div style={{ padding:"20px 18px 110px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", marginBottom:20 }}>
          <div style={{ fontSize:17, color:GREY }}>{jobs.length} job{jobs.length!==1?"s":""} this shift</div>
          <div style={{ fontSize:16, color:GREY }}>{new Date().toLocaleDateString()}</div>
        </div>

        {jobs.length===0 && (
          <div style={{ textAlign:"center", padding:"72px 0", color:GREY }}>
            <div style={{ fontSize:60, marginBottom:14 }}>🔥</div>
            <div style={{ fontSize:22 }}>No jobs yet.</div>
            <div style={{ fontSize:17, marginTop:8 }}>Tap below to start your first job.</div>
          </div>
        )}

        {jobs.map(job => {
          const {done,total} = jobProgress(job);
          const leftColor = job.status==="approved" ? GREEN : job.status==="pending" ? YELLOW : RED;
          return (
            <div key={job.code}
              onClick={()=>job.status==="inProgress" ? openJob(job) : (setReviewJob(job), setScreen("review"))}
              style={{
                background:DARK, borderRadius:16, padding:22, marginBottom:16,
                border:"1px solid "+BORDER, cursor:"pointer",
                borderLeft:"5px solid "+leftColor,
              }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
                <div style={{ flex:1, minWidth:0, marginRight:12 }}>
                  <div style={{ fontSize:24, fontWeight:700, color:WHITE }}>{job.clientName}</div>
                  <div style={{ fontSize:14, color:GREY, fontFamily:"monospace", marginTop:4 }}>{job.code}</div>
                  {job.address && <div style={{ fontSize:14, color:GREY, marginTop:3 }}>{job.address}</div>}
                </div>
                <StatusPill status={job.status} />
              </div>
              <ProgressBar done={done} total={total} />
              {job.deficiencies?.length>0 && (
                <div style={{ fontSize:16, color:YELLOW, marginTop:12 }}>
                  ⚠ {job.deficiencies.length} deficiencie{job.deficiencies.length!==1?"s":""} flagged
                </div>
              )}
              <div style={{ fontSize:15, color:GREY, marginTop:10 }}>
                Tap to {job.status==="inProgress"?"continue →":"review →"}
              </div>
            </div>
          );
        })}
      </div>
      <BottomBar><BigBtn label="+ NEW JOB" onClick={()=>setScreen("newJob")} /></BottomBar>
    </Page>
  );

  // ── NEW JOB ───────────────────────────────────────────────────────────────
  if (screen==="newJob") return (
    <Page>
      {snack && <Snack msg={snack.msg} color={snack.color} />}
      <Header title="New Job" onBack={()=>setScreen("shift")} />
      <div style={{ padding:28, display:"flex", flexDirection:"column", gap:24 }}>
        <div style={{ textAlign:"center", padding:"16px 0 4px" }}>
          <div style={{ fontSize:52 }}>🔥</div>
          <div style={{ color:GREY, fontSize:18, marginTop:10 }}>Enter client info to generate job code</div>
        </div>
        <div>
          <FieldLabel text="Client Name *" />
          <TextInput value={newName} onChange={e=>setNewName(e.target.value)} placeholder="e.g. Smith Family" autoFocus />
        </div>
        <div>
          <FieldLabel text="Service Address (optional)" />
          <TextInput value={newAddr} onChange={e=>setNewAddr(e.target.value)} placeholder="123 Main St" />
        </div>
        {newName.trim() && (
          <div style={{ background:STEEL, borderRadius:14, padding:20, textAlign:"center", border:"1px solid "+BORDER }}>
            <div style={{ fontSize:13, color:GREY, letterSpacing:3, textTransform:"uppercase" }}>Job Code Preview</div>
            <div style={{ fontSize:28, fontFamily:"monospace", color:RED, fontWeight:700, marginTop:8, letterSpacing:2 }}>
              {genCode(newName)}
            </div>
            <div style={{ fontSize:14, color:GREY, marginTop:6 }}>Auto-generated · unique to this job</div>
          </div>
        )}
        <BigBtn label="CREATE JOB & START →" onClick={()=>{
          if(!newName.trim()){toast("Enter client name",RED);return;}
          const code = genCode(newName);
          const job  = {
            code, clientName:newName, address:newAddr, techName,
            date: new Date().toLocaleDateString(),
            status:"inProgress", media:{}, deficiencies:[], createdAt:Date.now(),
          };
          setJobs(p=>[...p,job]);
          setNewName(""); setNewAddr("");
          openJob(job);
        }} />
      </div>
    </Page>
  );

  // ── CHECKLIST ─────────────────────────────────────────────────────────────
  if (screen==="checklist" && activeJob) return (
    <ChecklistScreen
      job={activeJob}
      phase={phase}
      setPhase={setPhase}
      snack={snack}
      onCapture={(id,m) => {
        patch(activeJob.code, j => {
          const old = j.media[id] || { primary:null, extras:[], note:"" };
          return { ...j, media:{ ...j.media, [id]:{ ...old, primary:m } } };
        });
        toast("✓ Saved");
      }}
      onAddExtra={(id,m) => {
        patch(activeJob.code, j => {
          const old = j.media[id] || { primary:null, extras:[], note:"" };
          return { ...j, media:{ ...j.media, [id]:{ ...old, extras:[...(old.extras||[]),m] } } };
        });
        toast("✓ Extra photo added");
      }}
      onDeficiency={d => {
        patch(activeJob.code, j => ({ ...j, deficiencies:[...(j.deficiencies||[]),d] }));
        toast("⚠ Deficiency logged", YELLOW);
      }}
      onReview={()=>{ setReviewJob(activeJob); setScreen("review"); }}
      onBack={()=>setScreen("shift")}
    />
  );

  // ── REVIEW ────────────────────────────────────────────────────────────────
  if (screen==="review" && reviewJob) return (
    <ReviewScreen
      job={reviewJob}
      snack={snack}
      onBack={()=>setScreen("shift")}
      onSubmit={submitJob}
      onDeletePrimary={id=>patch(reviewJob.code, j => {
        const old = j.media[id]||{};
        return { ...j, media:{ ...j.media, [id]:{ ...old, primary:null } } };
      })}
      onSetPrimary={(id,img)=>patch(reviewJob.code, j => {
        const old = j.media[id]||{ primary:null, extras:[] };
        const newExtras = old.extras.filter(e=>e.url!==img.url);
        return { ...j, media:{ ...j.media, [id]:{ ...old, primary:img, extras:old.primary?[...newExtras,old.primary]:newExtras } } };
      })}
      onDeleteExtra={(id,url)=>patch(reviewJob.code, j => {
        const old = j.media[id]||{};
        return { ...j, media:{ ...j.media, [id]:{ ...old, extras:(old.extras||[]).filter(e=>e.url!==url) } } };
      })}
    />
  );

  // ── ADMIN LOGIN ───────────────────────────────────────────────────────────
  if (screen==="adminLogin") return (
    <Page>
      {snack && <Snack msg={snack.msg} color={snack.color} />}
      <Header title="Admin Access" onBack={()=>setScreen("home")} />
      <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", minHeight:"80vh", gap:32, padding:32 }}>
        <Logo large />
        <div style={{ width:"100%", maxWidth:400 }}>
          <FieldLabel text="Admin PIN" />
          <TextInput type="password" value="" onChange={()=>{}} placeholder="Enter PIN"
            onKey={e=>{ if(e.key==="Enter") enterAdmin(); }} />
        </div>
        <div style={{ width:"100%", maxWidth:400 }}>
          <BigBtn label="ENTER DASHBOARD" onClick={enterAdmin} />
        </div>
        <div style={{ fontSize:14, color:GREY }}>Demo mode — any PIN works</div>
      </div>
    </Page>
  );

  // ── CLIENT REPORT ─────────────────────────────────────────────────────────
  if (screen==="report" && reportJob) return (
    <ClientReport job={reportJob} onBack={()=>setScreen("admin")} />
  );

  // ── ADMIN DASHBOARD ───────────────────────────────────────────────────────
  if (screen==="admin") return (
    <AdminScreen
      jobs={[...cloud.filter(c=>!jobs.some(j=>j.code===c.code)), ...jobs]}
      snack={snack}
      onPreview={job=>{ setReportJob(job); setScreen("report"); }}
      onApprove={code=>{ patch(code,j=>({...j,status:"approved"})); setStatus(code,"approved").then(()=>toast("✓ Approved",GREEN)).catch(()=>toast("Approve failed",RED)); }}
      onBack={()=>setScreen("home")}
      toast={toast}
    />
  );

  return null;
}

// ─── CHECKLIST SCREEN ─────────────────────────────────────────────────────────
function ChecklistScreen({ job, phase, setPhase, snack, onCapture, onAddExtra, onDeficiency, onReview, onBack }) {
  const [captureItem, setCaptureItem] = useState(null);
  const [captureMode, setCaptureMode] = useState("primary");
  const [defItem, setDefItem]         = useState(null);

  const items    = CHECKLIST[phase];
  const sections = [...new Set(items.map(i=>i.section))];
  const { done, total } = jobProgress(job);

  return (
    <Page>
      {snack && <Snack msg={snack.msg} color={snack.color} />}
      <Header
        title={job.clientName}
        sub={job.code+" · "+done+"/"+total+" done"}
        onBack={onBack}
        rightLabel="REVIEW"
        onRight={onReview}
      />

      {/* ── Phase tabs ── */}
      <div style={{ display:"flex", width:"100%", background:DARK, borderBottom:"2px solid "+BORDER }}>
        {PHASES.map(p => {
          const cnt = CHECKLIST[p].filter(i=>job.media?.[i.id]?.primary).length;
          const tot = CHECKLIST[p].length;
          return (
            <button key={p} onClick={()=>setPhase(p)} style={{
              flex:1, padding:"14px 4px 12px",
              fontSize:13, fontWeight:700,
              color: phase===p ? RED : GREY,
              background:"none", border:"none",
              borderBottom: phase===p ? "4px solid "+RED : "4px solid transparent",
              cursor:"pointer",
            }}>
              <div style={{ fontSize:14 }}>{p}</div>
              <div style={{ fontSize:14, marginTop:4, fontWeight:700, color:cnt===tot ? GREEN : GREY }}>{cnt}/{tot}</div>
            </button>
          );
        })}
      </div>

      <div style={{ padding:"16px 18px 110px" }}>
        {/* Deficiency banner */}
        {job.deficiencies?.length>0 && (
          <div style={{ background:YELLOW+"18", border:"2px solid "+YELLOW+"55", borderRadius:12, padding:"14px 18px", marginBottom:16, fontSize:17, color:YELLOW }}>
            ⚠ {job.deficiencies.length} deficiencie{job.deficiencies.length!==1?"s":""} logged
            {job.deficiencies.filter(d=>d.critical).length>0 &&
              <span style={{ color:RED, fontWeight:700 }}> · {job.deficiencies.filter(d=>d.critical).length} critical</span>}
          </div>
        )}

        {sections.map(sec => (
          <div key={sec} style={{ marginBottom:26 }}>
            {/* Section heading */}
            <div style={{
              fontSize:13, color:RED, letterSpacing:4, textTransform:"uppercase",
              fontFamily:"'Oswald',sans-serif", marginBottom:12, paddingBottom:8,
              borderBottom:"2px solid "+BORDER,
            }}>— {sec} —</div>

            {items.filter(i=>i.section===sec).map(item => {
              const mdata   = job.media?.[item.id] || { primary:null, extras:[] };
              const primary = mdata.primary;
              const extras  = mdata.extras || [];

              return (
                <div key={item.id} style={{ paddingBottom:14, marginBottom:4, borderBottom:"1px solid "+STEEL }}>
                  <div style={{ display:"flex", alignItems:"center", gap:14, paddingTop:14 }}>

                    {/* Thumbnail */}
                    {primary?.url && primary.type==="photo"
                      ? <div style={{ position:"relative", flexShrink:0 }}>
                          <img src={primary.url} alt="" style={{ width:68, height:68, objectFit:"cover", borderRadius:10, border:"3px solid "+GREEN }} />
                          {extras.length>0 && (
                            <div style={{ position:"absolute", bottom:3, right:3, background:"rgba(0,0,0,0.8)", borderRadius:10, padding:"2px 6px", fontSize:11, color:WHITE, fontWeight:700 }}>+{extras.length}</div>
                          )}
                        </div>
                      : primary?.url && primary.type==="video"
                      ? <div style={{ width:68, height:68, background:"#333", borderRadius:10, display:"flex", alignItems:"center", justifyContent:"center", fontSize:28, flexShrink:0, border:"3px solid "+GREEN }}>▶</div>
                      : <div style={{ width:68, height:68, borderRadius:10, background:STEEL, display:"flex", alignItems:"center", justifyContent:"center", fontSize:26, flexShrink:0, border:"2px solid "+(item.required ? RED+"66" : BORDER) }}>
                          {item.type==="video" ? "🎥" : "📷"}
                        </div>
                    }

                    {/* Label */}
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:17, color:primary ? LGREY : WHITE, fontWeight:primary?400:600, lineHeight:1.4 }}>{item.label}</div>
                      {primary
                        ? <div style={{ fontSize:15, color:GREEN, marginTop:4 }}>✓ {1+extras.length} photo{extras.length>0?"s":""} captured</div>
                        : item.required
                        ? <div style={{ fontSize:15, color:RED, marginTop:4 }}>Required</div>
                        : <div style={{ fontSize:15, color:GREY, marginTop:4 }}>Optional</div>
                      }
                    </div>

                    {/* ── SHOOT = GREEN   FLAG = RED ── */}
                    <div style={{ display:"flex", flexDirection:"column", gap:8, flexShrink:0 }}>
                      <SmBtn
                        label={primary ? "Redo" : item.type==="video" ? "▶ Rec" : "📷 Shoot"}
                        onClick={()=>{ setCaptureMode("primary"); setCaptureItem(item); }}
                        bg={GREEN}
                        fg={BLACK}
                      />
                      <SmBtn
                        label="⚠ Flag"
                        onClick={()=>setDefItem(item)}
                        bg={RED}
                        fg={WHITE}
                      />
                    </div>
                  </div>

                  {/* + Add More */}
                  {primary && (
                    <div style={{ marginTop:10, display:"flex", alignItems:"center", gap:10 }}>
                      <SmBtn
                        label="+ Add Photo"
                        onClick={()=>{ setCaptureMode("extra"); setCaptureItem(item); }}
                        bg={STEEL}
                        fg={WHITE}
                      />
                      {extras.length>0 && (
                        <div style={{ display:"flex", gap:6, overflowX:"auto", flex:1 }}>
                          {extras.map((ex,i) => (
                            <img key={i} src={ex.url} alt="" style={{ width:48, height:48, objectFit:"cover", borderRadius:8, flexShrink:0, border:"2px solid "+BORDER }} />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <BottomBar>
        <BigBtn label="REVIEW & SUBMIT →" onClick={onReview} bg={DARK} border={RED} fg={RED} />
      </BottomBar>

      {captureItem && (
        <CaptureModal
          item={captureItem}
          mode={captureMode}
          onSave={m=>{ captureMode==="extra" ? onAddExtra(captureItem.id,m) : onCapture(captureItem.id,m); setCaptureItem(null); }}
          onClose={()=>setCaptureItem(null)}
        />
      )}
      {defItem && (
        <DefModal
          itemLabel={defItem.label}
          onSave={d=>{ onDeficiency(d); setDefItem(null); }}
          onClose={()=>setDefItem(null)}
        />
      )}
    </Page>
  );
}

// ─── CAPTURE MODAL ────────────────────────────────────────────────────────────
function CaptureModal({ item, mode, onSave, onClose }) {
  const fileRef               = useRef();
  const [preview, setPreview] = useState(null);
  const [note, setNote]       = useState("");

  const handleFile = e => {
    const f = e.target.files[0];
    if(!f) return;
    setPreview({ url:URL.createObjectURL(f), type:f.type.startsWith("video")?"video":"photo" });
  };

  return (
    <BottomSheet onClose={onClose}>
      <div style={{ padding:"18px 24px 32px" }}>
        <div style={{ fontSize:14, color:RED, letterSpacing:3, textTransform:"uppercase", marginBottom:8 }}>
          {mode==="extra" ? "➕ ADD EXTRA PHOTO" : item.type==="video" ? "🎥 VIDEO" : "📷 PHOTO"} · {item.section}
        </div>
        <div style={{ fontSize:20, color:WHITE, fontWeight:700, marginBottom:24, lineHeight:1.3 }}>{item.label}</div>

        <input ref={fileRef} type="file" accept={item.type==="video"?"video/*":"image/*"} onChange={handleFile} style={{ display:"none" }} />

        {!preview ? (
          <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
            <BigBtn
              label={item.type==="video" ? "🎥  OPEN CAMERA — RECORD" : "📷  OPEN CAMERA — SHOOT"}
              onClick={()=>{ fileRef.current.setAttribute("capture","environment"); fileRef.current.click(); }}
              bg={GREEN} fg={BLACK}
            />
            <BigBtn
              label="📁  CHOOSE FROM GALLERY"
              onClick={()=>{ fileRef.current.removeAttribute("capture"); fileRef.current.click(); }}
              bg={STEEL} border={BORDER}
            />
            {item.type==="video" && <div style={{ textAlign:"center", fontSize:16, color:GREY }}>Max 30 seconds</div>}
          </div>
        ) : (
          <div>
            {preview.type==="photo"
              ? <img src={preview.url} alt="" style={{ width:"100%", borderRadius:12, maxHeight:280, objectFit:"cover", border:"3px solid "+GREEN }} />
              : <video src={preview.url} controls style={{ width:"100%", borderRadius:12, maxHeight:280 }} />
            }
            {mode!=="extra" && (
              <div style={{ marginTop:18 }}>
                <FieldLabel text="Add Note (optional)" />
                <TextInput value={note} onChange={e=>setNote(e.target.value)} placeholder="e.g. Heavy buildup on left burner" />
              </div>
            )}
            <div style={{ display:"flex", gap:14, marginTop:18 }}>
              <BigBtn label="↩  Retake" onClick={()=>setPreview(null)} bg={STEEL} border={BORDER} style={{ flex:1 }} />
              <BigBtn label="✓  SAVE" onClick={()=>onSave({...preview,note,capturedAt:Date.now()})} bg={GREEN} fg={BLACK} style={{ flex:1 }} />
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

// ─── DEFICIENCY MODAL ─────────────────────────────────────────────────────────
function DefModal({ itemLabel, onSave, onClose }) {
  const [tag,      setTag]      = useState(null);
  const [note,     setNote]     = useState("");
  const [critical, setCritical] = useState(false);
  const [hasMedia, setHasMedia] = useState(false);
  const fileRef = useRef();

  return (
    <BottomSheet onClose={onClose}>
      <div style={{ padding:"18px 24px 32px" }}>
        <div style={{ fontSize:14, color:YELLOW, letterSpacing:3, textTransform:"uppercase", marginBottom:6 }}>⚠ Flag Deficiency</div>
        <div style={{ fontSize:17, color:GREY, marginBottom:20, fontStyle:"italic" }}>Re: {itemLabel}</div>

        <FieldLabel text="Issue Type *" />
        <div style={{ display:"flex", flexWrap:"wrap", gap:10, marginBottom:22 }}>
          {DEF_TAGS.map(t => (
            <button key={t} onClick={()=>setTag(t)} style={{
              padding:"12px 18px", borderRadius:24, fontSize:16, cursor:"pointer",
              fontWeight:tag===t?700:400,
              background:tag===t?YELLOW:STEEL,
              color:tag===t?BLACK:LGREY,
              border:"1px solid "+(tag===t?YELLOW:BORDER),
              minHeight:50,
            }}>{t}</button>
          ))}
        </div>

        <div style={{ marginBottom:18 }}>
          <FieldLabel text="Description" />
          <TextInput value={note} onChange={e=>setNote(e.target.value)} placeholder="Describe the issue..." />
        </div>

        <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:20, cursor:"pointer" }} onClick={()=>setCritical(!critical)}>
          <div style={{ width:32, height:32, borderRadius:8, border:"2px solid "+(critical?RED:BORDER), background:critical?RED:"transparent", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
            {critical && <span style={{ color:WHITE, fontSize:22, fontWeight:700 }}>✓</span>}
          </div>
          <span style={{ fontSize:18, color:LGREY }}>Mark as <span style={{ color:RED, fontWeight:700 }}>Critical</span></span>
        </div>

        <input ref={fileRef} type="file" accept="image/*,video/*" capture="environment" onChange={e=>{ if(e.target.files[0]) setHasMedia(true); }} style={{ display:"none" }} />
        <BigBtn
          label={hasMedia ? "✓ Media attached — tap to replace" : "📷  Attach Photo or Video"}
          onClick={()=>fileRef.current.click()}
          bg={STEEL} border={BORDER}
        />
        <div style={{ marginTop:14 }}>
          <BigBtn
            label="LOG DEFICIENCY"
            onClick={()=>{ if(!tag) return; onSave({tag,note,critical,hasMedia,itemLabel,loggedAt:Date.now()}); }}
            bg={critical?RED:YELLOW} fg={critical?WHITE:BLACK}
          />
        </div>
      </div>
    </BottomSheet>
  );
}

// ─── REVIEW SCREEN ────────────────────────────────────────────────────────────
function ReviewScreen({ job, snack, onBack, onSubmit, onDeletePrimary, onSetPrimary, onDeleteExtra }) {
  const [expanded,  setExpanded]  = useState("BEFORE");
  const [lightbox,  setLightbox]  = useState(null);
  const { done, total } = jobProgress(job);
  const allRequired = PHASES.every(p => CHECKLIST[p].filter(i=>i.required).every(i=>job.media?.[i.id]?.primary));

  return (
    <Page>
      {snack && <Snack msg={snack.msg} color={snack.color} />}
      <Header title="Review & Submit" sub={job.code} onBack={onBack} />
      <div style={{ padding:"18px 18px 120px" }}>

        {/* Summary card */}
        <div style={{ background:DARK, borderRadius:16, padding:22, marginBottom:18, border:"1px solid "+BORDER }}>
          <div style={{ fontSize:26, fontWeight:700, color:WHITE }}>{job.clientName}</div>
          <div style={{ fontSize:15, color:GREY, fontFamily:"monospace", marginTop:5 }}>{job.code} · {job.date} · {job.techName}</div>
          {job.address && <div style={{ fontSize:15, color:GREY, marginTop:3 }}>{job.address}</div>}
          <div style={{ marginTop:16 }}>
            <ProgressBar done={done} total={total} color={allRequired?GREEN:RED} />
            <div style={{ fontSize:16, color:allRequired?GREEN:YELLOW, marginTop:10, fontWeight:700 }}>
              {allRequired ? "✓ All required items complete" : "⚠ Some required items missing"}
            </div>
          </div>
        </div>

        {/* Deficiencies */}
        {job.deficiencies?.length>0 && (
          <div style={{ background:YELLOW+"10", border:"2px solid "+YELLOW+"44", borderRadius:16, padding:18, marginBottom:18 }}>
            <div style={{ fontSize:15, color:YELLOW, fontWeight:700, letterSpacing:2, marginBottom:12 }}>
              ⚠ {job.deficiencies.length} DEFICIENCIES LOGGED
            </div>
            {job.deficiencies.map((d,i) => (
              <div key={i} style={{ padding:"10px 0", borderBottom:i<job.deficiencies.length-1?"1px solid "+YELLOW+"22":"none", fontSize:16 }}>
                <span style={{ color:d.critical?RED:YELLOW, fontWeight:700 }}>{d.critical?"🔴 CRITICAL — ":"⚠ "}{d.tag}</span>
                {d.note && <span style={{ color:LGREY }}> — {d.note}</span>}
                <div style={{ fontSize:14, color:GREY, marginTop:3 }}>Re: {d.itemLabel}</div>
              </div>
            ))}
          </div>
        )}

        {/* Phase accordions */}
        {PHASES.map(p => {
          const pitems = CHECKLIST[p];
          const pdone  = pitems.filter(i=>job.media?.[i.id]?.primary).length;
          const isOpen = expanded===p;
          return (
            <div key={p} style={{ marginBottom:12 }}>
              <button
                onClick={()=>setExpanded(isOpen?null:p)}
                style={{ width:"100%", display:"flex", justifyContent:"space-between", alignItems:"center", padding:"18px 20px", background:DARK, border:"1px solid "+BORDER, borderRadius:isOpen?"14px 14px 0 0":14, cursor:"pointer", color:WHITE }}
              >
                <span style={{ letterSpacing:2, fontSize:19, fontWeight:700 }}>{p}</span>
                <span style={{ fontSize:16, color:pdone===pitems.length?GREEN:GREY }}>{pdone}/{pitems.length} {isOpen?"▲":"▼"}</span>
              </button>

              {isOpen && (
                <div style={{ background:STEEL, border:"1px solid "+BORDER, borderTop:"none", borderRadius:"0 0 14px 14px" }}>
                  {pitems.map((item,idx) => {
                    const mdata   = job.media?.[item.id] || { primary:null, extras:[] };
                    const primary = mdata.primary;
                    const extras  = mdata.extras || [];
                    return (
                      <div key={item.id} style={{ padding:"16px 18px", borderBottom:idx<pitems.length-1?"1px solid "+BORDER:"none" }}>
                        <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:extras.length>0?12:0 }}>
                          {primary?.url
                            ? <img src={primary.url} alt="" onClick={()=>setLightbox(primary.url)}
                                style={{ width:64, height:64, objectFit:"cover", borderRadius:10, flexShrink:0, border:"3px solid "+GREEN, cursor:"pointer" }} />
                            : <div style={{ width:64, height:64, background:"#222", borderRadius:10, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, flexShrink:0, border:"1px solid "+(item.required?RED:BORDER) }}>
                                {item.required?"!":"○"}
                              </div>
                          }
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontSize:16, color:primary?LGREY:item.required?WHITE:GREY, lineHeight:1.3 }}>{item.label}</div>
                            {primary
                              ? <div style={{ fontSize:14, color:GREEN, marginTop:3 }}>✓ Primary · {extras.length} extra{extras.length!==1?"s":""}</div>
                              : item.required
                              ? <div style={{ fontSize:14, color:RED, marginTop:3 }}>MISSING — REQUIRED</div>
                              : <div style={{ fontSize:14, color:GREY, marginTop:3 }}>Not captured</div>
                            }
                            {primary?.note && <div style={{ fontSize:14, color:GREY, fontStyle:"italic", marginTop:2 }}>"{primary.note}"</div>}
                          </div>
                          {primary && (
                            <button onClick={()=>onDeletePrimary(item.id)} style={{ background:"none", border:"1px solid "+BORDER, borderRadius:8, color:GREY, padding:"10px 13px", fontSize:16, cursor:"pointer", minHeight:48 }}>✕</button>
                          )}
                        </div>

                        {extras.length>0 && (
                          <div style={{ marginTop:10 }}>
                            <div style={{ fontSize:13, color:GREY, marginBottom:6, letterSpacing:1 }}>EXTRAS — tap to set as primary</div>
                            <div style={{ display:"flex", gap:8, overflowX:"auto", paddingBottom:4 }}>
                              {extras.map((ex,i) => (
                                <div key={i} style={{ position:"relative", flexShrink:0 }}>
                                  <img src={ex.url} alt="" onClick={()=>onSetPrimary(item.id,ex)}
                                    style={{ width:56, height:56, objectFit:"cover", borderRadius:8, border:"2px solid "+BORDER, cursor:"pointer" }} />
                                  <button onClick={()=>onDeleteExtra(item.id,ex.url)}
                                    style={{ position:"absolute", top:-6, right:-6, width:20, height:20, borderRadius:"50%", background:RED, border:"none", color:WHITE, fontSize:12, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:700 }}>✕</button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <BottomBar>
        {!allRequired && <div style={{ fontSize:15, color:YELLOW, textAlign:"center", marginBottom:12 }}>⚠ Missing required items — you can still submit</div>}
        <BigBtn label="SUBMIT FOR ADMIN REVIEW →" onClick={onSubmit} />
      </BottomBar>

      {lightbox && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.96)", zIndex:200, display:"flex", alignItems:"center", justifyContent:"center" }} onClick={()=>setLightbox(null)}>
          <img src={lightbox} alt="" style={{ maxWidth:"95%", maxHeight:"90vh", borderRadius:12, objectFit:"contain" }} />
        </div>
      )}
    </Page>
  );
}

// ─── ADMIN SCREEN ─────────────────────────────────────────────────────────────
function AdminScreen({ jobs, snack, onApprove, onPreview, onBack, toast }) {
  const [filter, setFilter] = useState("all");
  const counts = {
    all:        jobs.length,
    inProgress: jobs.filter(j=>j.status==="inProgress").length,
    pending:    jobs.filter(j=>j.status==="pending").length,
    approved:   jobs.filter(j=>j.status==="approved").length,
  };
  const filtered = filter==="all" ? jobs : jobs.filter(j=>j.status===filter);

  return (
    <Page>
      {snack && <Snack msg={snack.msg} color={snack.color} />}
      <Header title="Admin Dashboard" onBack={onBack} />
      <div style={{ padding:"18px 18px 36px" }}>

        <div style={{ display:"flex", gap:10, marginBottom:20, overflowX:"auto", paddingBottom:4 }}>
          {["all","inProgress","pending","approved"].map(f => (
            <button key={f} onClick={()=>setFilter(f)} style={{
              padding:"12px 18px", borderRadius:24, fontSize:14, cursor:"pointer",
              whiteSpace:"nowrap", fontWeight:700, letterSpacing:1, minHeight:50,
              background:filter===f?RED:STEEL,
              color:filter===f?WHITE:GREY,
              border:"1px solid "+(filter===f?RED:BORDER),
            }}>
              {f==="all"?"ALL":f==="inProgress"?"IN PROG":f==="pending"?"PENDING":"APPROVED"} ({counts[f]})
            </button>
          ))}
        </div>

        {filtered.length===0 && (
          <div style={{ textAlign:"center", padding:64, color:GREY }}>
            <div style={{ fontSize:48, marginBottom:14 }}>📋</div>
            <div style={{ fontSize:20 }}>No jobs here</div>
          </div>
        )}

        {filtered.map(job => {
          const {done,total} = jobProgress(job);
          const leftColor = job.status==="approved"?GREEN:job.status==="pending"?YELLOW:RED;
          return (
            <div key={job.code} style={{ background:DARK, borderRadius:16, padding:22, marginBottom:16, border:"1px solid "+BORDER, borderLeft:"5px solid "+leftColor }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:14 }}>
                <div style={{ flex:1, minWidth:0, marginRight:12 }}>
                  <div style={{ fontSize:22, fontWeight:700, color:WHITE }}>{job.clientName}</div>
                  <div style={{ fontSize:14, color:GREY, fontFamily:"monospace", marginTop:3 }}>{job.code}</div>
                  <div style={{ fontSize:14, color:GREY, marginTop:3 }}>Tech: {job.techName} · {job.date}</div>
                </div>
                <StatusPill status={job.status} />
              </div>
              <ProgressBar done={done} total={total} />
              {job.deficiencies?.length>0 && (
                <div style={{ marginTop:12, fontSize:16, color:YELLOW }}>
                  ⚠ {job.deficiencies.filter(d=>d.critical).length} critical · {job.deficiencies.filter(d=>!d.critical).length} standard
                </div>
              )}
              {job.status==="pending" && (
                <div style={{ display:"flex", gap:12, marginTop:16 }}>
                  <BigBtn label="✓  APPROVE" onClick={()=>onApprove(job.code)} bg={GREEN} fg={BLACK} />
                  <BigBtn label="✎  EDITS" onClick={()=>toast("Coming soon",GREY)} bg={STEEL} border={BORDER} />
                </div>
              )}
              {(job.status==="pending" || job.status==="approved") && (
                <div style={{ marginTop:14 }}>
                  <BigBtn label="👁  PREVIEW CLIENT REPORT" onClick={()=>onPreview(job)} bg={STEEL} border={BORDER} />
                </div>
              )}
              {job.driveUrl && (
                <div style={{ marginTop:14 }}>
                  <a href={job.driveUrl} target="_blank" rel="noreferrer" style={{ display:"block", textAlign:"center", textDecoration:"none", padding:"20px 16px", borderRadius:14, fontSize:20, fontWeight:700, letterSpacing:2, background:STEEL, color:WHITE, border:"2px solid "+BORDER }}>📁  OPEN DRIVE FOLDER</a>
                </div>
              )}
              {job.status==="approved" && (
                <div style={{ background:GREEN+"15", border:"1px solid "+GREEN+"44", borderRadius:12, padding:16, marginTop:14 }}>
                  <div style={{ fontSize:15, color:GREEN, marginBottom:5 }}>✓ Client report link is live</div>
                  <div style={{ fontSize:14, color:GREY, fontFamily:"monospace", wordBreak:"break-all" }}>
                    yourgrillguy.com/report/{job.code.toLowerCase()}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Page>
  );
}

// ─── CLIENT REPORT (hybrid: clean layout + friendly tone) ────────────────────
function ClientReport({ job, onBack }) {
  const INK = "#1a1a1a", SOFT = "#666", LINE = "#e2e2e2";
  const photosFor = (phase, section) =>
    CHECKLIST[phase].filter(i=>i.section===section && i.type==="photo")
      .map(i=>({ label:i.label, m:job.media?.[i.id]?.primary })).filter(x=>x.m?.url);
  const sections = ["Overall Setup","The Grill","Grates & Internals","Outdoor Kitchen","Surrounding Area"];
  const finals = CHECKLIST.FINAL.map(i=>({ label:i.label, m:job.media?.[i.id]?.primary })).filter(x=>x.m?.url);
  const defs = job.deficiencies || [];

  const Thumb = ({ x }) => (
    <div style={{ marginBottom:8, breakInside:"avoid" }}>
      <img src={x.m.url} alt={x.label} style={{ width:"100%", borderRadius:6, display:"block" }} />
      <div style={{ fontSize:11, color:SOFT, marginTop:3 }}>{x.label}</div>
    </div>
  );

  return (
    <div style={{ background:"#fff", color:INK, minHeight:"100vh", fontFamily:"'Oswald','Helvetica Neue',sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Oswald:wght@400;600;700&display=swap');
        @media print { .noprint { display:none !important; } body { background:#fff; } }
      `}</style>

      {/* Tool bar — hidden when printing */}
      <div className="noprint" style={{ background:DARK, padding:"12px 16px", display:"flex", gap:10, position:"sticky", top:0, zIndex:20 }}>
        <button onClick={onBack} style={{ background:"none", border:"2px solid "+BORDER, color:WHITE, borderRadius:10, padding:"12px 16px", fontSize:16, fontWeight:700, cursor:"pointer" }}>← BACK</button>
        <button onClick={()=>window.print()} style={{ flex:1, background:RED, border:"none", color:WHITE, borderRadius:10, padding:"12px 16px", fontSize:16, fontWeight:700, letterSpacing:1, cursor:"pointer" }}>⬇ SAVE AS PDF</button>
      </div>

      <div style={{ maxWidth:640, margin:"0 auto", padding:"0 18px 40px" }}>
        {/* Brand header */}
        <div style={{ background:BLACK, color:WHITE, textAlign:"center", padding:"26px 16px", margin:"0 -18px 20px" }}>
          <div style={{ fontSize:13, letterSpacing:8, color:"#aaa" }}>🔥 YOUR</div>
          <div style={{ fontSize:38, fontWeight:700, letterSpacing:5, lineHeight:1.1 }}>GRILL GUY</div>
          <div style={{ height:3, background:RED, margin:"8px auto", width:"60%" }} />
          <div style={{ fontSize:12, letterSpacing:4, color:"#aaa" }}>BBQ & OUTDOOR KITCHEN CLEANING</div>
        </div>

        <div style={{ fontSize:22, fontWeight:600, marginBottom:6 }}>Hi {job.clientName}!</div>
        <div style={{ fontSize:16, color:SOFT, lineHeight:1.5, marginBottom:20 }}>
          Your grill is clean and ready to cook. Here's your service report.
        </div>

        {/* Job details */}
        <div style={{ border:"1px solid "+LINE, borderRadius:10, padding:"14px 16px", marginBottom:24, fontSize:15, lineHeight:1.8 }}>
          <div><b>Job code:</b> {job.code}</div>
          <div><b>Date:</b> {job.date}</div>
          <div><b>Technician:</b> {job.techName}</div>
          {job.address && <div><b>Address:</b> {job.address}</div>}
        </div>

        {/* Deficiencies first — pre-existing conditions */}
        {defs.length>0 && (
          <div style={{ background:"#fff6e5", border:"2px solid "+YELLOW, borderRadius:10, padding:"14px 16px", marginBottom:26 }}>
            <div style={{ fontSize:17, fontWeight:700, marginBottom:4 }}>⚠ Noted before service began</div>
            <div style={{ fontSize:13, color:SOFT, marginBottom:10 }}>These were photographed on arrival, before any work started.</div>
            {defs.map((d,i)=>(
              <div key={i} style={{ fontSize:15, padding:"6px 0", borderTop:i?"1px solid #f0dcae":"none" }}>
                <b style={{ color:d.critical?RED:"#a86b00" }}>{d.critical?"CRITICAL — ":""}{d.tag}</b>
                {d.note ? " — "+d.note : ""}
                <div style={{ fontSize:12, color:SOFT }}>Re: {d.itemLabel}</div>
              </div>
            ))}
          </div>
        )}

        {/* Before & After by section */}
        <div style={{ fontSize:20, fontWeight:700, letterSpacing:2, borderBottom:"3px solid "+RED, paddingBottom:6, marginBottom:16 }}>BEFORE & AFTER</div>
        {sections.map(sec=>{
          const b = photosFor("BEFORE",sec), a = photosFor("AFTER",sec);
          if (!b.length && !a.length) return null;
          return (
            <div key={sec} style={{ marginBottom:26, breakInside:"avoid" }}>
              <div style={{ fontSize:16, fontWeight:700, color:RED, letterSpacing:2, marginBottom:8, textTransform:"uppercase" }}>{sec}</div>
              <div style={{ display:"flex", gap:12 }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:12, fontWeight:700, letterSpacing:2, color:SOFT, marginBottom:6 }}>BEFORE</div>
                  {b.length ? b.map((x,i)=><Thumb key={i} x={x}/>) : <div style={{ fontSize:12, color:"#aaa" }}>—</div>}
                </div>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:12, fontWeight:700, letterSpacing:2, color:GREEN, marginBottom:6 }}>AFTER</div>
                  {a.length ? a.map((x,i)=><Thumb key={i} x={x}/>) : <div style={{ fontSize:12, color:"#aaa" }}>—</div>}
                </div>
              </div>
            </div>
          );
        })}

        {/* Final videos & hero shot */}
        {finals.length>0 && (
          <div style={{ marginBottom:26 }}>
            <div style={{ fontSize:20, fontWeight:700, letterSpacing:2, borderBottom:"3px solid "+RED, paddingBottom:6, marginBottom:14 }}>FINAL RESULTS</div>
            {finals.map((x,i)=>(
              <div key={i} style={{ marginBottom:14, breakInside:"avoid" }}>
                {x.m.type==="video"
                  ? <video src={x.m.url} controls style={{ width:"100%", borderRadius:8 }} />
                  : <img src={x.m.url} alt={x.label} style={{ width:"100%", borderRadius:8 }} />}
                <div style={{ fontSize:13, color:SOFT, marginTop:4 }}>{x.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Review ask + footer */}
        <div style={{ textAlign:"center", background:"#f6f6f6", borderRadius:10, padding:"20px 16px" }}>
          <div style={{ fontSize:18, fontWeight:600, marginBottom:6 }}>Enjoying your clean grill?</div>
          <div style={{ fontSize:14, color:SOFT, marginBottom:12 }}>A quick Google review means the world to us.</div>
          <div style={{ display:"inline-block", background:RED, color:WHITE, padding:"12px 24px", borderRadius:8, fontWeight:700, letterSpacing:1 }}>LEAVE A REVIEW</div>
        </div>
        <div style={{ textAlign:"center", fontSize:13, color:SOFT, marginTop:18 }}>Your Grill Guy · yourgrillguy.com</div>
      </div>
    </div>
  );
}
