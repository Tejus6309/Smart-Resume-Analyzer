// web/src/main.jsx
import { createRoot } from "./react-runtime.js";

// web/src/CareerApp.jsx
import { useEffect, useRef, useState } from "./react-runtime.js";

// web/src/document-details.mjs
var jobSection = /^(?:about (?:us|the company|the job|the role)|the role|overview|job summary|(?:key )?responsibilities|(?:required |preferred )?(?:skills|qualifications|requirements)|what (?:you.ll do|we offer)|benefits)\b/i;
var resumeSection = /^(?:about me|profile|(?:professional |career )?summary|(?:work |professional )?experience|employment|education|skills|objective|projects|certifications)\b/i;
var roleEnding = /\b(?:developer|engineer|analyst|designer|manager|director|specialist|coordinator|associate|consultant|assistant|architect|administrator|technician|intern|lead|officer|scientist|accountant|recruiter|writer|teacher|nurse|representative|product owner|scrum master)(?:\s+(?:[IVX]{1,3}|\d+|\([^()]{1,35}\)))?$/i;
var companyEnding = /\b(?:inc|corp|corporation|company|co|llc|llp|ltd|limited|pvt|plc|group|technologies|solutions|software|systems|labs|studio|studios)\.?$/i;
var jobMetadata = /\b(?:remote|hybrid|on[- ]site|part[- ]time|full[- ]time|contract(?:or)?|permanent|engineering|department|product team)\b/i;
var contact = /[\w.+-]+@[\w.-]+\.\p{L}{2,}|https?:\/\/|(?:linkedin|github)\.com|(?:\+?\d[\d ().-]{7,}\d)/iu;
function openingLines(text, heading, section) {
  const lines = [];
  for (const rawLine of text.split(/\r\n?|\n/)) {
    const line = rawLine.trim().replace(/\s+/g, " ");
    if (!line || heading.test(line)) continue;
    if (section.test(line) || lines.length === 8) break;
    lines.push(line);
  }
  return lines;
}
function labeledValue(lines, label) {
  for (const line of lines) {
    const value = line.match(label)?.[1].trim();
    if (value && value.length <= 120 && /\p{L}/u.test(value)) return value;
  }
  return "";
}
function looksLikeRole(value) {
  return value.length <= 120 && value.split(" ").length <= 10 && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .&+/#()'-]*$/u.test(value) && roleEnding.test(value);
}
function looksLikeCompany(value) {
  return value.length <= 120 && value.split(" ").length <= 8 && /^\p{L}[\p{L}\p{M}\p{N} .&+'’()-]*$/u.test(value) && !looksLikeRole(value) && !jobMetadata.test(value) && !jobSection.test(value);
}
function detectJobDetails(text) {
  const lines = openingLines(text, /^(?:job description|job posting|job opening|vacancy)\s*:?$/i, jobSection);
  let title = labeledValue(lines, /^(?:job title|position(?: title)?|role|title)\s*:\s*(.+)$/i);
  let company = labeledValue(lines, /^(?:company(?: name)?|employer|organi[sz]ation(?: name)?)\s*:\s*(.+)$/i);
  for (const [index, line] of lines.slice(0, 4).entries()) {
    const atCompany = line.match(/^(.+?)\s+at\s+(.+)$/i);
    const [role, employer, ...inlineMetadata] = line.split(/\s+[\/|·–—-]\s+/);
    const roleValue = atCompany?.[1] ?? role;
    if (!looksLikeRole(roleValue)) continue;
    title ||= roleValue;
    const nextLine = lines[index + 1] || "";
    const previousLine = lines[index - 1] || "";
    const [nextEmployer, ...metadata] = nextLine.split(/\s+[\/|·–—-]\s+/);
    const inlineCompany = atCompany?.[2].split(/\s+[\/|·–—-]\s+/)[0] ?? employer;
    if (!company && inlineCompany && looksLikeCompany(inlineCompany) && (atCompany || companyEnding.test(inlineCompany) || inlineMetadata.some((part) => jobMetadata.test(part)))) {
      company = inlineCompany;
    } else if (!company && looksLikeCompany(nextEmployer) && (companyEnding.test(nextEmployer) || metadata.some((part) => jobMetadata.test(part)))) {
      company = nextEmployer;
    } else if (!company && looksLikeCompany(previousLine) && companyEnding.test(previousLine)) {
      company = previousLine;
    }
    break;
  }
  return { title, company };
}
function looksLikeName(value) {
  return value.length <= 120 && value.split(" ").length <= 6 && /^\p{L}[\p{L}\p{M}'’.-]*(?: \p{L}[\p{L}\p{M}'’.-]*)*$/u.test(value) && !resumeSection.test(value) && !looksLikeRole(value) && !companyEnding.test(value);
}
function detectCandidateName(text) {
  const lines = openingLines(text, /^(?:r[eé]sum[eé]|cv|curriculum vitae)\s*:?$/i, resumeSection);
  const labeled = labeledValue(lines, /^(?:(?:candidate|full|applicant) )?name\s*:\s*(.+)$/i);
  if (labeled && looksLikeName(labeled)) return labeled;
  const [first = "", ...following] = lines;
  const [name, ...inlineDetails] = first.split(/\s+[\/|·]\s+/);
  const hasContact = [...inlineDetails, ...following.slice(0, 3)].some((line) => contact.test(line));
  if (looksLikeName(name) && (hasContact || !inlineDetails.length && looksLikeRole(following[0] || ""))) {
    return name;
  }
  return "";
}

// web/src/analytics.mjs
function parseHistory(line) {
  const [header, ...details] = String(line).split(/\r?\n/);
  const match = header.match(/^#(\d+) \| (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) IST \| (.*?) \| (.*) \| (N\/A|\d+(?:\.\d+)?%)$/);
  const role = match?.[4].match(/^(.*) \((.*)\)$/);
  const skillLine = details.join("\n").match(/^Matched: (.*?) \| Missing: (.*)$/s);
  const skills = (value) => !value || value === "(none)" ? [] : value.split(", ");
  const score = match && match[5] !== "N/A" ? Number.parseFloat(match[5]) : null;
  return {
    id: match?.[1] ?? header,
    candidate: match?.[3] ?? "Analysis",
    title: role?.[1] ?? match?.[4] ?? header,
    company: role?.[2] ?? "",
    time: match?.[2] ?? "",
    score: Number.isFinite(score) && score >= 0 && score <= 100 ? score : null,
    matched: skills(skillLine?.[1]),
    missing: skills(skillLine?.[2]),
    raw: String(line)
  };
}
function summarize(workspace, history) {
  const rows = (history ?? []).map(parseHistory);
  const numeric = rows.filter((row) => row.score !== null);
  const best = /* @__PURE__ */ new Map();
  for (const row of numeric) {
    const key = row.title + "\0" + row.company;
    if (!best.has(key) || best.get(key).score < row.score) best.set(key, row);
  }
  return {
    resumes: workspace?.resumes?.length ?? 0,
    jobs: workspace?.jobs?.length ?? 0,
    analyses: rows.length,
    average: numeric.length ? numeric.reduce((sum, row) => sum + row.score, 0) / numeric.length : null,
    rows,
    recent: rows.slice(0, 5),
    trend: numeric.slice(0, 12).reverse(),
    best: [...best.values()].sort((a, b) => b.score - a.score).slice(0, 3)
  };
}
function displayScore(score, places = 0) {
  return Number.isFinite(score) ? score.toFixed(places) + "%" : "N/A";
}
function scoreTone(score) {
  return score === null || !Number.isFinite(score) ? "neutral" : score >= 80 ? "success" : score >= 50 ? "warning" : "danger";
}

// web/src/CareerApp.jsx
import { Fragment, jsx, jsxs } from "./react-runtime.js";
async function apiRequest(path, body) {
  const response = await fetch(path, body === void 0 ? {} : {
    method: "POST",
    headers: { "X-Resume-Matcher": "1" },
    body
  });
  if (!response.ok) {
    if (response.status === 401 && !["/login", "/register"].includes(path)) window.dispatchEvent(new Event("session-ended"));
    const message = await response.text();
    throw new Error(message === "Could not read or write a local file. Check the project folder." ? "Could not read or write the requested file. Please try again." : message || "The request failed.");
  }
  return response.headers.get("Content-Type")?.startsWith("application/json") ? response.json() : response.text();
}
var navigation = [
  ["overview", "Overview", "grid"],
  ["analysis", "Resume Analysis", "scan"],
  ["resumes", "Saved Resumes", "document"],
  ["jobs", "Job Descriptions", "briefcase"],
  ["comparison", "Job Comparison", "compare"],
  ["history", "Analysis History", "history"]
];
var titles = Object.fromEntries(navigation.map(([key, label]) => [key, label]));
function activePage() {
  const hash = window.location.hash.slice(1);
  return hash === "workspace" ? "analysis" : titles[hash] ? hash : "overview";
}
function go(page) {
  window.location.hash = page;
}
var scoreValue = (match) => match.progress >= 0 && Number.isFinite(match.progress) ? match.progress : null;
var skillList = (values) => Array.isArray(values) ? values : [];
function Icon({ name, size = 20, ...props }) {
  const paths = {
    logo: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("path", { d: "M4 19V9l8-5 8 5v10" }),
      /* @__PURE__ */ jsx("path", { d: "m7 14 3 3 7-8" }),
      /* @__PURE__ */ jsx("path", { d: "M4 19h16" })
    ] }),
    grid: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("rect", { x: "3.5", y: "3.5", width: "7", height: "7", rx: "1.5" }),
      /* @__PURE__ */ jsx("rect", { x: "13.5", y: "3.5", width: "7", height: "7", rx: "1.5" }),
      /* @__PURE__ */ jsx("rect", { x: "3.5", y: "13.5", width: "7", height: "7", rx: "1.5" }),
      /* @__PURE__ */ jsx("rect", { x: "13.5", y: "13.5", width: "7", height: "7", rx: "1.5" })
    ] }),
    scan: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("path", { d: "M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3M6 12h12" }),
      /* @__PURE__ */ jsx("path", { d: "M9 8h6m-6 8h6" })
    ] }),
    document: /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", { d: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8m-8 4h5" }) }),
    briefcase: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("rect", { x: "3", y: "7", width: "18", height: "14", rx: "2" }),
      /* @__PURE__ */ jsx("path", { d: "M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12a23 23 0 0 0 18 0M10 13h4" })
    ] }),
    compare: /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", { d: "M4 7h16M4 17h16M8 3 4 7l4 4m8 2 4 4-4 4" }) }),
    history: /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", { d: "M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l4 2" }) }),
    chart: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("path", { d: "M3 3v18h18M7 15l4-5 4 3 6-7" }),
      /* @__PURE__ */ jsx("path", { d: "M17 6h4v4" })
    ] }),
    target: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "9" }),
      /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "5" }),
      /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "1" })
    ] }),
    upload: /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", { d: "M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4" }) }),
    download: /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", { d: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" }) }),
    logout: /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", { d: "M10 4H5v16h5m-1-8h12m-4-4 4 4-4 4" }) }),
    plus: /* @__PURE__ */ jsx("path", { d: "M12 5v14M5 12h14" }),
    arrow: /* @__PURE__ */ jsx("path", { d: "M4 12h15m-6-6 6 6-6 6" }),
    chevron: /* @__PURE__ */ jsx("path", { d: "m9 18 6-6-6-6" }),
    down: /* @__PURE__ */ jsx("path", { d: "m6 9 6 6 6-6" }),
    menu: /* @__PURE__ */ jsx("path", { d: "M4 6h16M4 12h16M4 18h16" }),
    collapse: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("rect", { x: "3", y: "4", width: "18", height: "16", rx: "2" }),
      /* @__PURE__ */ jsx("path", { d: "M9 4v16m7-11-3 3 3 3" })
    ] }),
    search: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("circle", { cx: "10.5", cy: "10.5", r: "6.5" }),
      /* @__PURE__ */ jsx("path", { d: "m16 16 4 4" })
    ] }),
    eye: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("path", { d: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" }),
      /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "3" })
    ] }),
    eyeOff: /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", { d: "m3 3 18 18M9 6.5a12 12 0 0 1 3-.5c6.5 0 10 6 10 6a16 16 0 0 1-3 3.5M6 8A15 15 0 0 0 2 12s3.5 6 10 6a11 11 0 0 0 4-.7" }) }),
    check: /* @__PURE__ */ jsx("path", { d: "m5 12 4 4L19 6" }),
    alert: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "9" }),
      /* @__PURE__ */ jsx("path", { d: "M12 8v5m0 3h.01" })
    ] }),
    close: /* @__PURE__ */ jsx("path", { d: "m6 6 12 12M18 6 6 18" }),
    spark: /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", { d: "m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z" }) }),
    shield: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("path", { d: "M12 3 4 6v6c0 4 4 7 8 9 4-2 8-5 8-9V6z" }),
      /* @__PURE__ */ jsx("path", { d: "m9 12 2 2 4-4" })
    ] }),
    clock: /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "9" }),
      /* @__PURE__ */ jsx("path", { d: "M12 7v5l3 2" })
    ] }),
    list: /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", { d: "M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1" }) })
  };
  return /* @__PURE__ */ jsx("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", ...props, children: paths[name] || paths.document });
}
function Brand({ compact = false }) {
  return /* @__PURE__ */ jsxs("a", { className: "brand", href: "#overview", "aria-label": "Smart Resume Analyzer And Job Matcher", children: [
    /* @__PURE__ */ jsx("span", { className: "brand-symbol", children: /* @__PURE__ */ jsx(Icon, { name: "logo", size: 25 }) }),
    !compact && /* @__PURE__ */ jsxs("span", { className: "brand-copy", children: [
      /* @__PURE__ */ jsx("strong", { children: "Smart Resume Analyzer" }),
      /* @__PURE__ */ jsx("small", { children: "AND JOB MATCHER" })
    ] })
  ] });
}
function Button({ children, icon, variant = "primary", className = "", ...props }) {
  return /* @__PURE__ */ jsxs("button", { className: "btn " + variant + " " + className, ...props, children: [
    icon && /* @__PURE__ */ jsx(Icon, { name: icon, size: 17 }),
    /* @__PURE__ */ jsx("span", { children })
  ] });
}
function LinkButton({ page, children, icon, variant = "secondary" }) {
  return /* @__PURE__ */ jsxs("a", { className: "btn " + variant, href: "#" + page, children: [
    icon && /* @__PURE__ */ jsx(Icon, { name: icon, size: 17 }),
    /* @__PURE__ */ jsx("span", { children })
  ] });
}
function Notice({ notice, id }) {
  if (!notice) return null;
  return /* @__PURE__ */ jsxs("div", { id, className: "notice " + (notice.error ? "error" : notice.busy ? "busy" : "ok"), role: notice.error ? "alert" : "status", children: [
    notice.busy ? /* @__PURE__ */ jsx("span", { className: "spinner" }) : /* @__PURE__ */ jsx(Icon, { name: notice.error ? "alert" : "check", size: 17 }),
    /* @__PURE__ */ jsx("span", { children: notice.message })
  ] });
}
function Empty({ icon = "document", title, children, action }) {
  return /* @__PURE__ */ jsxs("div", { className: "empty", children: [
    /* @__PURE__ */ jsx("span", { className: "empty-icon", children: /* @__PURE__ */ jsx(Icon, { name: icon, size: 26 }) }),
    /* @__PURE__ */ jsx("h3", { children: title }),
    /* @__PURE__ */ jsx("p", { children }),
    action
  ] });
}
function Card({ title, icon, subtitle, action, children, className = "" }) {
  return /* @__PURE__ */ jsxs("section", { className: "card " + className, children: [
    title && /* @__PURE__ */ jsxs("div", { className: "card-head", children: [
      /* @__PURE__ */ jsxs("div", { className: "card-heading", children: [
        icon && /* @__PURE__ */ jsx("span", { className: "section-icon", children: /* @__PURE__ */ jsx(Icon, { name: icon, size: 19 }) }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("h2", { children: title }),
          subtitle && /* @__PURE__ */ jsx("p", { children: subtitle })
        ] })
      ] }),
      action
    ] }),
    children
  ] });
}
function PageHeading({ eyebrow, title, children, action }) {
  return /* @__PURE__ */ jsxs("header", { className: "page-heading", children: [
    /* @__PURE__ */ jsxs("div", { children: [
      eyebrow && /* @__PURE__ */ jsx("div", { className: "eyebrow", children: eyebrow }),
      /* @__PURE__ */ jsx("h1", { children: title }),
      /* @__PURE__ */ jsx("p", { children })
    ] }),
    action && /* @__PURE__ */ jsx("div", { className: "heading-actions", children: action })
  ] });
}
function Skeleton({ rows = 3 }) {
  return /* @__PURE__ */ jsx("div", { className: "skeleton-list", role: "status", "aria-label": "Loading", children: Array.from({ length: rows }, (_, i) => /* @__PURE__ */ jsx("div", { className: "skeleton" }, i)) });
}
function Shell({ username, page, onLogout, signingOut, children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    setMobile(false);
  }, [page]);
  useEffect(() => {
    if (!mobile) return;
    const close = (event) => {
      if (event.key === "Escape") setMobile(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [mobile]);
  return /* @__PURE__ */ jsxs("div", { className: "shell " + (collapsed ? "sidebar-collapsed " : "") + (mobile ? "mobile-open" : ""), children: [
    /* @__PURE__ */ jsx("a", { href: "#main-content", className: "skip-link", onClick: (event) => {
      event.preventDefault();
      document.getElementById("main-content")?.focus();
    }, children: "Skip to content" }),
    mobile && /* @__PURE__ */ jsx("button", { className: "mobile-overlay", "aria-label": "Close navigation", onClick: () => setMobile(false) }),
    /* @__PURE__ */ jsxs("aside", { className: "sidebar", "aria-label": "Sidebar", children: [
      /* @__PURE__ */ jsx("button", { type: "button", className: "icon-btn collapse-toggle", title: collapsed ? "Expand navigation" : "Collapse navigation", "aria-label": collapsed ? "Expand navigation" : "Collapse navigation", "aria-expanded": !collapsed, "aria-controls": "sidebar-navigation", onClick: () => setCollapsed((value) => !value), children: /* @__PURE__ */ jsx(Icon, { name: "chevron", size: 17 }) }),
      /* @__PURE__ */ jsxs("div", { className: "sidebar-brand", children: [
        /* @__PURE__ */ jsx(Brand, { compact: collapsed && !mobile }),
        /* @__PURE__ */ jsx("button", { type: "button", className: "icon-btn mobile-close", "aria-label": "Close navigation", onClick: () => setMobile(false), children: /* @__PURE__ */ jsx(Icon, { name: "close" }) })
      ] }),
      /* @__PURE__ */ jsxs("nav", { id: "sidebar-navigation", className: "nav", "aria-label": "Main navigation", children: [
        /* @__PURE__ */ jsx("p", { className: "nav-label", children: "WORKSPACE" }),
        navigation.map(([key, label, icon]) => /* @__PURE__ */ jsxs("a", { href: "#" + key, className: "nav-link " + (page === key ? "active" : ""), "aria-current": page === key ? "page" : void 0, title: label, children: [
          /* @__PURE__ */ jsx(Icon, { name: icon, size: 20 }),
          /* @__PURE__ */ jsx("span", { children: label }),
          page === key && /* @__PURE__ */ jsx("i", { className: "nav-indicator" })
        ] }, key))
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "sidebar-bottom", children: [
        /* @__PURE__ */ jsx("div", { className: "profile", children: /* @__PURE__ */ jsxs("div", { className: "profile-summary", title: username + " - Career workspace", children: [
          /* @__PURE__ */ jsx("span", { className: "avatar", "aria-hidden": "true", children: username.slice(0, 1).toUpperCase() }),
          /* @__PURE__ */ jsxs("span", { className: "profile-name", children: [
            /* @__PURE__ */ jsx("strong", { children: username }),
            /* @__PURE__ */ jsx("small", { children: "Career workspace" })
          ] })
        ] }) }),
        /* @__PURE__ */ jsxs("button", { className: "nav-link logout-link", onClick: onLogout, disabled: signingOut, title: "Sign out", children: [
          /* @__PURE__ */ jsx(Icon, { name: "logout" }),
          /* @__PURE__ */ jsx("span", { children: signingOut ? "Signing out\u2026" : "Sign out" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "shell-content", children: /* @__PURE__ */ jsxs("main", { className: "main-content", id: "main-content", tabIndex: -1, children: [
      /* @__PURE__ */ jsx("button", { type: "button", className: "icon-btn mobile-menu", "aria-label": "Open navigation", "aria-expanded": mobile, onClick: () => setMobile(true), children: /* @__PURE__ */ jsx(Icon, { name: "menu" }) }),
      children
    ] }) })
  ] });
}
function Auth({ request, onSuccess, onNotice, notice }) {
  const [register, setRegister] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new URLSearchParams(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    onNotice(null);
    try {
      const session = await request(register ? "/register" : "/login", form);
      onSuccess(session.username);
    } catch (e) {
      setError({ message: e.message, error: true });
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ jsxs("div", { className: "auth-shell", children: [
    /* @__PURE__ */ jsxs("section", { className: "auth-visual", children: [
      /* @__PURE__ */ jsx(Brand, {}),
      /* @__PURE__ */ jsxs("div", { className: "auth-hero", children: [
        /* @__PURE__ */ jsxs("span", { className: "auth-kicker", children: [
          /* @__PURE__ */ jsx(Icon, { name: "spark", size: 16 }),
          " CAREER INTELLIGENCE"
        ] }),
        /* @__PURE__ */ jsxs("h1", { children: [
          "Find the fit.",
          /* @__PURE__ */ jsx("br", {}),
          /* @__PURE__ */ jsx("em", { children: "Own your future." })
        ] }),
        /* @__PURE__ */ jsx("p", { children: "Turn your resume into a clear view of your strengths, skill gaps and the opportunities that align." }),
        /* @__PURE__ */ jsxs("div", { className: "auth-art", "aria-hidden": "true", children: [
          /* @__PURE__ */ jsx("div", { className: "art-grid" }),
          /* @__PURE__ */ jsxs("div", { className: "art-panel", children: [
            /* @__PURE__ */ jsxs("span", { children: [
              /* @__PURE__ */ jsx(Icon, { name: "document", size: 19 }),
              " Resume insights"
            ] }),
            /* @__PURE__ */ jsxs("div", { className: "art-main", children: [
              /* @__PURE__ */ jsx("div", { className: "art-ring", children: /* @__PURE__ */ jsx(Icon, { name: "target", size: 45 }) }),
              /* @__PURE__ */ jsxs("div", { children: [
                /* @__PURE__ */ jsx("strong", { children: "Readiness, refined." }),
                /* @__PURE__ */ jsx("small", { children: "Skills \u2022 Requirements \u2022 Opportunities" }),
                /* @__PURE__ */ jsx("i", {}),
                /* @__PURE__ */ jsx("i", {}),
                /* @__PURE__ */ jsx("i", {})
              ] })
            ] }),
            /* @__PURE__ */ jsxs("div", { className: "art-tags", children: [
              /* @__PURE__ */ jsxs("span", { children: [
                /* @__PURE__ */ jsx(Icon, { name: "check", size: 13 }),
                " Matched skills"
              ] }),
              /* @__PURE__ */ jsxs("span", { children: [
                /* @__PURE__ */ jsx(Icon, { name: "chart", size: 13 }),
                " Growth areas"
              ] })
            ] })
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "art-float", children: [
            /* @__PURE__ */ jsx(Icon, { name: "spark", size: 26 }),
            /* @__PURE__ */ jsxs("div", { children: [
              /* @__PURE__ */ jsx("strong", { children: "Know your next step" }),
              /* @__PURE__ */ jsx("small", { children: "Built for meaningful decisions" })
            ] })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("p", { className: "auth-footer", children: [
        /* @__PURE__ */ jsx(Icon, { name: "shield", size: 17 }),
        " Your career journey, made clearer."
      ] })
    ] }),
    /* @__PURE__ */ jsxs("section", { className: "auth-form-side", children: [
      /* @__PURE__ */ jsx("div", { className: "auth-top", children: /* @__PURE__ */ jsx("span", { className: "auth-mobile-brand", children: /* @__PURE__ */ jsx(Brand, {}) }) }),
      /* @__PURE__ */ jsxs("div", { className: "auth-form-wrap", children: [
        /* @__PURE__ */ jsx("span", { className: "eyebrow", children: "YOUR CAREER WORKSPACE" }),
        /* @__PURE__ */ jsx("h2", { children: register ? "Create your account" : "Welcome back" }),
        /* @__PURE__ */ jsx("p", { className: "auth-description", children: register ? "Start discovering your career fit." : "Sign in to continue to your career workspace." }),
        /* @__PURE__ */ jsx(Notice, { notice }),
        /* @__PURE__ */ jsxs("form", { className: "form-stack", onSubmit: submit, children: [
          /* @__PURE__ */ jsx("label", { htmlFor: "username", children: "Username" }),
          /* @__PURE__ */ jsx("input", { id: "username", name: "username", placeholder: "Enter your username", autoComplete: "username", minLength: 3, maxLength: 32, required: true }),
          /* @__PURE__ */ jsx("label", { htmlFor: "password", children: "Password" }),
          /* @__PURE__ */ jsxs("div", { className: "password-field", children: [
            /* @__PURE__ */ jsx("input", { id: "password", name: "password", placeholder: "Enter your password", type: visible ? "text" : "password", minLength: 8, maxLength: 128, autoComplete: register ? "new-password" : "current-password", required: true }),
            /* @__PURE__ */ jsx("button", { type: "button", className: "icon-btn", "aria-label": visible ? "Hide password" : "Show password", onClick: () => setVisible(!visible), children: /* @__PURE__ */ jsx(Icon, { name: visible ? "eyeOff" : "eye", size: 19 }) })
          ] }),
          register && /* @__PURE__ */ jsx("small", { className: "field-hint", children: "Use at least 8 characters. Usernames allow letters, digits, dots, underscores and hyphens." }),
          /* @__PURE__ */ jsx(Notice, { notice: error }),
          /* @__PURE__ */ jsx(Button, { type: "submit", disabled: busy, className: "wide-btn", icon: busy ? void 0 : "arrow", children: busy ? "Please wait\u2026" : register ? "Create account" : "Sign in" })
        ] }, register ? "register" : "login"),
        /* @__PURE__ */ jsxs("p", { className: "auth-switch", children: [
          register ? "Already have an account?" : "New to Smart Resume Analyzer?",
          " ",
          /* @__PURE__ */ jsx("button", { onClick: () => {
            setRegister(!register);
            setError(null);
            setVisible(false);
          }, disabled: busy, children: register ? "Sign in" : "Create account" })
        ] })
      ] }),
      /* @__PURE__ */ jsx("p", { className: "auth-bottom", children: "Smart Resume Analyzer And Job Matcher" })
    ] })
  ] });
}
function Score({ value, large = false }) {
  const tone = scoreTone(value);
  const amount = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return /* @__PURE__ */ jsxs("div", { className: "score-ring " + tone + (large ? " large" : ""), role: "img", "aria-label": value === null ? "Match score not available" : displayScore(value, 2) + " match score", children: [
    /* @__PURE__ */ jsxs("svg", { viewBox: "0 0 120 120", "aria-hidden": "true", children: [
      /* @__PURE__ */ jsx("circle", { cx: "60", cy: "60", r: "51", className: "ring-track" }),
      /* @__PURE__ */ jsx("circle", { cx: "60", cy: "60", r: "51", className: "ring-value", strokeDasharray: String(amount * 3.2044) + " 320.44", transform: "rotate(-90 60 60)" })
    ] }),
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("strong", { children: value === null ? "N/A" : displayScore(value, large ? 2 : 0) }),
      /* @__PURE__ */ jsx("span", { children: "Match score" })
    ] })
  ] });
}
function ScoreBadge({ value, exact = false }) {
  return /* @__PURE__ */ jsx("span", { className: "score-badge " + scoreTone(value), children: displayScore(value, exact ? 2 : 0) });
}
function Progress({ value, label = "Match score" }) {
  return /* @__PURE__ */ jsx("progress", { className: "progress " + scoreTone(value), "aria-label": value === null ? label + " unavailable" : label, max: 100, value: value ?? 0 });
}
function Skills({ items, type = "neutral" }) {
  return items.length ? /* @__PURE__ */ jsx("div", { className: "skill-tags", children: items.map((skill) => /* @__PURE__ */ jsxs("span", { className: "skill " + type, children: [
    type === "success" && /* @__PURE__ */ jsx(Icon, { name: "check", size: 12 }),
    " ",
    skill
  ] }, skill)) }) : /* @__PURE__ */ jsx("span", { className: "muted", children: "None" });
}
function TrendChart({ rows, average }) {
  if (!rows.length) return /* @__PURE__ */ jsx(Empty, { icon: "chart", title: "No score trends yet", children: "Complete an analysis with recognized job skills to see your match score history." });
  const width = 580, height = 190, x0 = 36, y0 = 10, chartW = 522, chartH = 142;
  const coordinates = rows.map((r, i) => [x0 + (rows.length === 1 ? chartW / 2 : chartW * i / (rows.length - 1)), y0 + chartH * (1 - r.score / 100)]);
  const path = coordinates.map(([x, y], i) => (i ? "L" : "M") + x + "," + y).join(" ");
  const area = path + " L" + coordinates.at(-1)[0] + "," + (y0 + chartH) + " L" + coordinates[0][0] + "," + (y0 + chartH) + " Z";
  return /* @__PURE__ */ jsxs("div", { className: "chart-content", children: [
    /* @__PURE__ */ jsxs("div", { className: "chart-stat", children: [
      /* @__PURE__ */ jsx("strong", { children: displayScore(average, 1) }),
      /* @__PURE__ */ jsx("span", { children: "Average recorded score" })
    ] }),
    /* @__PURE__ */ jsxs("svg", { className: "trend-chart", viewBox: "0 0 " + width + " " + height, role: "img", "aria-label": "Match score trend for " + rows.length + " recent analyses", children: [
      /* @__PURE__ */ jsx("defs", { children: /* @__PURE__ */ jsxs("linearGradient", { id: "trend-fill", x1: "0", y1: "0", x2: "0", y2: "1", children: [
        /* @__PURE__ */ jsx("stop", { offset: "0%", stopColor: "var(--chart-turquoise)", stopOpacity: ".20" }),
        /* @__PURE__ */ jsx("stop", { offset: "100%", stopColor: "var(--chart-turquoise)", stopOpacity: ".015" })
      ] }) }),
      [100, 75, 50, 25, 0].map((tick) => /* @__PURE__ */ jsxs("g", { children: [
        /* @__PURE__ */ jsxs("text", { x: 2, y: y0 + chartH * (1 - tick / 100) + 4, children: [
          tick,
          "%"
        ] }),
        /* @__PURE__ */ jsx("line", { x1: x0, y1: y0 + chartH * (1 - tick / 100), x2: x0 + chartW, y2: y0 + chartH * (1 - tick / 100) })
      ] }, tick)),
      rows.length > 1 && /* @__PURE__ */ jsx("path", { d: area, fill: "url(#trend-fill)" }),
      /* @__PURE__ */ jsx("path", { d: path, fill: "none", stroke: "var(--chart-turquoise)", strokeWidth: "2.7", strokeLinejoin: "round" }),
      coordinates.map(([x, y], i) => /* @__PURE__ */ jsx("circle", { cx: x, cy: y, r: "4.5", className: "chart-point", children: /* @__PURE__ */ jsx("title", { children: rows[i].time + ": " + displayScore(rows[i].score, 2) }) }, i)),
      coordinates.filter((_, i) => i === 0 || i === coordinates.length - 1 || coordinates.length > 4 && i === Math.floor(coordinates.length / 2)).map(([x], i, arr) => /* @__PURE__ */ jsx("text", { x, y: height - 10, textAnchor: i === 0 && arr.length > 1 ? "start" : i === arr.length - 1 && arr.length > 1 ? "end" : "middle", children: rows[coordinates.findIndex((p) => p[0] === x)].time.slice(0, 10) }, x))
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "chart-legend", children: [
      /* @__PURE__ */ jsx("span", {}),
      " Recent numeric match scores ",
      /* @__PURE__ */ jsx("small", { children: "Oldest to newest" })
    ] })
  ] });
}
function Metrics({ stats, workspace, history, notice }) {
  const metrics = [
    ["Saved resumes", stats.resumes, "document", "blue", "Available for reuse"],
    ["Job descriptions", stats.jobs, "briefcase", "turquoise", "In your workspace"],
    ["Average match score", displayScore(stats.average, 1), "target", "green", "Recognized requirements"],
    ["Analyses completed", stats.analyses, "chart", "amber", "Recorded comparisons"]
  ];
  return /* @__PURE__ */ jsx("div", { className: "metrics-grid", children: metrics.map(([label, value, icon, style, hint], index) => /* @__PURE__ */ jsxs("div", { className: "metric card", children: [
    /* @__PURE__ */ jsxs("div", { className: "metric-top", children: [
      /* @__PURE__ */ jsx("span", { children: label }),
      /* @__PURE__ */ jsx("span", { className: "metric-icon " + style, children: /* @__PURE__ */ jsx(Icon, { name: icon, size: 20 }) })
    ] }),
    !(index < 2 ? workspace : history) ? notice?.error ? /* @__PURE__ */ jsx("strong", { children: "\u2014" }) : /* @__PURE__ */ jsx("div", { className: "skeleton metric-skeleton" }) : /* @__PURE__ */ jsx("strong", { children: value }),
    /* @__PURE__ */ jsx("small", { children: hint })
  ] }, label)) });
}
function HistoryTable({ rows, minimal = false }) {
  const [expanded, setExpanded] = useState(null);
  return /* @__PURE__ */ jsx("div", { className: "table-wrap", children: /* @__PURE__ */ jsxs("table", { className: "data-table", children: [
    /* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsxs("tr", { children: [
      /* @__PURE__ */ jsx("th", { children: "Candidate / resume" }),
      /* @__PURE__ */ jsx("th", { children: "Job opportunity" }),
      /* @__PURE__ */ jsx("th", { children: "Match" }),
      /* @__PURE__ */ jsx("th", { children: "Date & time" }),
      !minimal && /* @__PURE__ */ jsx("th", { children: "Status" }),
      /* @__PURE__ */ jsx("th", { children: /* @__PURE__ */ jsx("span", { className: "sr-only", children: "Details" }) })
    ] }) }),
    /* @__PURE__ */ jsx("tbody", { children: rows.map((row, index) => /* @__PURE__ */ jsx(HistoryRow, { row, minimal, expanded: expanded === index, onExpand: () => setExpanded(expanded === index ? null : index) }, row.id + ":" + index)) })
  ] }) });
}
function HistoryRow({ row, minimal, expanded, onExpand }) {
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsxs("tr", { children: [
      /* @__PURE__ */ jsx("td", { children: /* @__PURE__ */ jsxs("div", { className: "table-person", children: [
        /* @__PURE__ */ jsx("span", { className: "mini-avatar", children: row.candidate.slice(0, 1).toUpperCase() }),
        /* @__PURE__ */ jsx("strong", { children: row.candidate })
      ] }) }),
      /* @__PURE__ */ jsxs("td", { children: [
        /* @__PURE__ */ jsx("strong", { children: row.title }),
        /* @__PURE__ */ jsx("small", { children: row.company || "\u2014" })
      ] }),
      /* @__PURE__ */ jsx("td", { children: /* @__PURE__ */ jsx(ScoreBadge, { value: row.score, exact: true }) }),
      /* @__PURE__ */ jsxs("td", { children: [
        /* @__PURE__ */ jsx("span", { children: row.time ? row.time.slice(0, 10) : "\u2014" }),
        /* @__PURE__ */ jsx("small", { children: row.time ? row.time.slice(11) + " IST" : "" })
      ] }),
      !minimal && /* @__PURE__ */ jsx("td", { children: /* @__PURE__ */ jsxs("span", { className: "completed", children: [
        /* @__PURE__ */ jsx(Icon, { name: "check", size: 13 }),
        " Completed"
      ] }) }),
      /* @__PURE__ */ jsx("td", { children: /* @__PURE__ */ jsx("button", { className: "icon-btn", type: "button", title: "Analysis details", "aria-label": "Details for " + row.title, "aria-expanded": expanded, onClick: onExpand, children: /* @__PURE__ */ jsx(Icon, { name: expanded ? "down" : "chevron", size: 17 }) }) })
    ] }),
    expanded && /* @__PURE__ */ jsx("tr", { className: "detail-row", children: /* @__PURE__ */ jsx("td", { colSpan: minimal ? 5 : 6, children: /* @__PURE__ */ jsxs("div", { className: "history-detail", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h4", { children: "Matched skills" }),
        /* @__PURE__ */ jsx(Skills, { items: row.matched, type: "success" })
      ] }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h4", { children: "Missing skills" }),
        /* @__PURE__ */ jsx(Skills, { items: row.missing, type: "warning" })
      ] }),
      !row.time && /* @__PURE__ */ jsx("p", { children: row.raw })
    ] }) }) })
  ] });
}
function Overview({ username, workspace, history, notice, retry, newResume }) {
  const stats = summarize(workspace, history);
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx(PageHeading, { eyebrow: "YOUR CAREER AT A GLANCE", title: "Welcome back, " + username + ".", action: /* @__PURE__ */ jsx(LinkButton, { variant: "primary", page: "analysis", icon: "scan", children: "Analyze resume" }), children: "Explore your career fit, discover opportunities and track your progress." }),
    /* @__PURE__ */ jsxs("section", { className: "welcome-banner", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsxs("span", { className: "banner-kicker", children: [
          /* @__PURE__ */ jsx(Icon, { name: "spark", size: 15 }),
          " CAREER WORKSPACE"
        ] }),
        /* @__PURE__ */ jsx("h2", { children: "Make every application count." }),
        /* @__PURE__ */ jsx("p", { children: "Compare your experience with real job requirements and take the next step with clarity." }),
        /* @__PURE__ */ jsxs("div", { className: "banner-actions", children: [
          /* @__PURE__ */ jsx(Button, { icon: "plus", variant: "banner-btn", onClick: newResume, children: "Add a resume" }),
          /* @__PURE__ */ jsx(LinkButton, { page: "jobs", variant: "banner-secondary", icon: "briefcase", children: "Add a job" })
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "banner-art", "aria-hidden": "true", children: [
        /* @__PURE__ */ jsx("div", { className: "orbit orbit-one" }),
        /* @__PURE__ */ jsx("div", { className: "orbit orbit-two" }),
        /* @__PURE__ */ jsx("div", { className: "orbit orbit-three" }),
        /* @__PURE__ */ jsx("span", { className: "banner-icon", children: /* @__PURE__ */ jsx(Icon, { name: "target", size: 62 }) }),
        /* @__PURE__ */ jsx("span", { className: "banner-chip chip-one", children: /* @__PURE__ */ jsx(Icon, { name: "check", size: 19 }) }),
        /* @__PURE__ */ jsx("span", { className: "banner-chip chip-two", children: /* @__PURE__ */ jsx(Icon, { name: "chart", size: 21 }) })
      ] })
    ] }),
    /* @__PURE__ */ jsx(Notice, { notice }),
    notice?.error && /* @__PURE__ */ jsx(Button, { variant: "secondary", onClick: retry, icon: "history", children: "Retry loading" }),
    /* @__PURE__ */ jsx(Metrics, { stats, workspace, history, notice }),
    /* @__PURE__ */ jsxs("div", { className: "overview-grid", children: [
      /* @__PURE__ */ jsx(Card, { title: "Match score trend", subtitle: "Performance across recent comparisons", icon: "chart", action: /* @__PURE__ */ jsxs("span", { className: "pill", children: [
        /* @__PURE__ */ jsx(Icon, { name: "clock", size: 13 }),
        " Recent"
      ] }), children: !history && !notice?.error ? /* @__PURE__ */ jsx(Skeleton, {}) : /* @__PURE__ */ jsx(TrendChart, { rows: stats.trend, average: stats.average }) }),
      /* @__PURE__ */ jsx(Card, { title: "Best opportunities", subtitle: "Highest scores recorded in history", icon: "target", action: /* @__PURE__ */ jsxs("a", { className: "text-link", href: "#comparison", children: [
        "Compare ",
        /* @__PURE__ */ jsx(Icon, { name: "arrow", size: 15 })
      ] }), children: !history && !notice?.error ? /* @__PURE__ */ jsx(Skeleton, {}) : stats.best.length ? /* @__PURE__ */ jsx("div", { className: "opportunity-list", children: stats.best.map((row, i) => /* @__PURE__ */ jsxs("div", { className: "opportunity", children: [
        /* @__PURE__ */ jsx("span", { className: "rank-number", children: String(i + 1).padStart(2, "0") }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("strong", { children: row.title }),
          /* @__PURE__ */ jsx("small", { children: row.company }),
          /* @__PURE__ */ jsx(Progress, { value: row.score })
        ] }),
        /* @__PURE__ */ jsx(ScoreBadge, { value: row.score })
      ] }, row.title + row.company)) }) : /* @__PURE__ */ jsx(Empty, { icon: "target", title: "Discover your best fit", children: "Analyze a resume against saved jobs to uncover your top matches." }) })
    ] }),
    /* @__PURE__ */ jsx(Card, { title: "Recent analysis activity", subtitle: "Latest results across your workspace", icon: "history", action: /* @__PURE__ */ jsxs("a", { className: "text-link", href: "#history", children: [
      "View history ",
      /* @__PURE__ */ jsx(Icon, { name: "arrow", size: 16 })
    ] }), children: !history && !notice?.error ? /* @__PURE__ */ jsx(Skeleton, {}) : stats.recent.length ? /* @__PURE__ */ jsx(HistoryTable, { rows: stats.recent, minimal: true }) : /* @__PURE__ */ jsx(Empty, { icon: "history", title: "No analyses yet", action: /* @__PURE__ */ jsx(LinkButton, { page: "analysis", icon: "scan", children: "Start an analysis" }), children: "Your recent comparisons will appear here." }) })
  ] });
}
function Upload({ id, request, disabled, busy, setBusy, onText }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const [file, setFile] = useState(null);
  const [notice, setNotice] = useState(null);
  async function read(chosen) {
    if (!chosen || disabled || busy) return;
    const ext = chosen.name.split(".").pop().toLowerCase();
    setFile(null);
    if (!["pdf", "docx"].includes(ext) || chosen.size > 5 * 1024 * 1024 || chosen.size === 0) {
      if (input.current) input.current.value = "";
      setNotice({ error: true, message: "Choose a non-empty PDF or DOCX file up to 5 MB." });
      return;
    }
    setBusy(true);
    setNotice({ busy: true, message: "Reading " + chosen.name + "\u2026" });
    try {
      const text = await request("/extract?" + ext, chosen);
      onText(text);
      setFile(chosen);
      setNotice({ message: "Document imported. Review the extracted text below." });
    } catch (e) {
      if (input.current) input.current.value = "";
      setNotice({ error: true, message: e.message });
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ jsxs("div", { className: "upload-area", children: [
    /* @__PURE__ */ jsxs("div", { className: "dropzone " + (drag ? "dragging " : "") + (disabled || busy ? "disabled" : ""), onDragOver: (e) => {
      e.preventDefault();
      if (!disabled && !busy) setDrag(true);
    }, onDragLeave: () => setDrag(false), onDrop: (e) => {
      e.preventDefault();
      setDrag(false);
      if (input.current) input.current.value = "";
      read(e.dataTransfer.files[0]);
    }, children: [
      /* @__PURE__ */ jsx("span", { className: "upload-icon", children: /* @__PURE__ */ jsx(Icon, { name: "upload", size: 23 }) }),
      /* @__PURE__ */ jsx("strong", { children: "Drag and drop your document" }),
      /* @__PURE__ */ jsx("small", { children: "PDF or DOCX \xB7 up to 5 MB" }),
      /* @__PURE__ */ jsx("label", { htmlFor: id, className: "btn secondary upload-button", children: "Browse files" }),
      /* @__PURE__ */ jsx("input", { ref: input, id, type: "file", accept: ".pdf,.docx", disabled: disabled || busy, "aria-describedby": id + "-status", onChange: (e) => read(e.target.files[0]) })
    ] }),
    file && /* @__PURE__ */ jsxs("div", { className: "file-preview", children: [
      /* @__PURE__ */ jsx("span", { className: "section-icon", children: /* @__PURE__ */ jsx(Icon, { name: "document" }) }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("strong", { children: file.name }),
        /* @__PURE__ */ jsxs("small", { children: [
          Math.max(1, Math.ceil(file.size / 1024)),
          " KB \xB7 ",
          file.name.split(".").pop().toUpperCase(),
          " \xB7 Text extracted"
        ] })
      ] }),
      /* @__PURE__ */ jsx(Icon, { name: "check", size: 19 })
    ] }),
    /* @__PURE__ */ jsx(Notice, { id: id + "-status", notice })
  ] });
}
function ReportActions({ request, match, resumeId }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  async function save() {
    setBusy(true);
    setNotice(null);
    try {
      await request("/report", new URLSearchParams({ saved: String(resumeId), job: String(match.jobId), report: match.report }));
      setNotice({ message: resumeId ? "Resume report updated." : "Report saved." });
    } catch (e) {
      setNotice({ error: true, message: e.message });
    } finally {
      setBusy(false);
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([match.report], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "match-report.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  }
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsxs("div", { className: "report-actions", children: [
      /* @__PURE__ */ jsx(Button, { variant: "secondary", icon: "download", onClick: download, children: "Download report" }),
      /* @__PURE__ */ jsx(Button, { variant: "secondary", icon: "document", disabled: busy, onClick: save, children: busy ? "Saving\u2026" : resumeId ? "Append to report" : "Save report" })
    ] }),
    /* @__PURE__ */ jsx(Notice, { notice })
  ] });
}
function MatchDetails({ match, resumeId, request, full = false }) {
  const score = scoreValue(match);
  return /* @__PURE__ */ jsxs("div", { className: "match-details", children: [
    /* @__PURE__ */ jsxs("div", { className: "score-summary", children: [
      /* @__PURE__ */ jsx(Score, { value: score, large: full }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("span", { className: "eyebrow", children: "REQUIRED SKILLS COVERAGE" }),
        /* @__PURE__ */ jsxs("h3", { children: [
          match.matched.length,
          " of ",
          match.requiredCount,
          " matched"
        ] }),
        /* @__PURE__ */ jsx("p", { children: score === null ? "No recognizable required skills." : "Based on the recognized skills in this job description." }),
        /* @__PURE__ */ jsx(Progress, { value: score, label: "Required skills coverage" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "skills-group", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsxs("h4", { children: [
          /* @__PURE__ */ jsx("span", { className: "skill-dot success" }),
          " Matched skills ",
          /* @__PURE__ */ jsx("small", { children: match.matched.length })
        ] }),
        /* @__PURE__ */ jsx(Skills, { items: skillList(match.matched), type: "success" })
      ] }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsxs("h4", { children: [
          /* @__PURE__ */ jsx("span", { className: "skill-dot warning" }),
          " Missing skills ",
          /* @__PURE__ */ jsx("small", { children: match.missing.length })
        ] }),
        /* @__PURE__ */ jsx(Skills, { items: skillList(match.missing), type: "warning" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "recommendation", children: [
      /* @__PURE__ */ jsx(Icon, { name: "spark", size: 20 }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("strong", { children: "Application insight" }),
        /* @__PURE__ */ jsx("p", { children: match.recommendation })
      ] })
    ] }),
    /* @__PURE__ */ jsx(ReportActions, { request, match, resumeId })
  ] });
}
function Results({ data, request, ranked, resultRef }) {
  const [expanded, setExpanded] = useState(null);
  useEffect(() => {
    setExpanded(data?.matches?.[0]?.jobId ?? null);
  }, [data]);
  return /* @__PURE__ */ jsx("div", { className: "results-column", ref: resultRef, children: /* @__PURE__ */ jsx(Card, { title: ranked ? "Ranked opportunities" : "Analysis results", subtitle: data ? data.name + (data.resumeId ? " \xB7 Resume #" + data.resumeId : "") : "Your career insight starts here", icon: ranked ? "compare" : "target", children: !data ? /* @__PURE__ */ jsxs(Empty, { icon: "scan", title: "Ready when you are", children: [
    "Select a resume and ",
    ranked ? "compare it with all saved jobs" : "choose a job description",
    " to discover your match score and skill gaps."
  ] }) : /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsxs("div", { className: "results-meta", children: [
      /* @__PURE__ */ jsxs("span", { children: [
        data.matches.length,
        " ",
        data.matches.length === 1 ? "opportunity" : "opportunities"
      ] }),
      /* @__PURE__ */ jsxs("span", { className: "completed", children: [
        /* @__PURE__ */ jsx(Icon, { name: "check", size: 14 }),
        " Analysis complete"
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "detected", children: [
      /* @__PURE__ */ jsx("h4", { children: "Skills detected in resume" }),
      /* @__PURE__ */ jsx(Skills, { items: data.skills })
    ] }),
    data.matches.map((match, index) => /* @__PURE__ */ jsxs("article", { className: "match-card " + (index === 0 && scoreValue(match) !== null && data.matches.length > 1 ? "top-match" : ""), children: [
      /* @__PURE__ */ jsxs("div", { className: "match-title", children: [
        /* @__PURE__ */ jsx("div", { className: "match-company-icon", children: /* @__PURE__ */ jsx(Icon, { name: "briefcase", size: 21 }) }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("h3", { children: match.title }),
          /* @__PURE__ */ jsx("p", { children: match.company }),
          index === 0 && scoreValue(match) !== null && data.matches.length > 1 && /* @__PURE__ */ jsxs("span", { className: "best-label", children: [
            /* @__PURE__ */ jsx(Icon, { name: "spark", size: 12 }),
            " TOP MATCH"
          ] })
        ] }),
        /* @__PURE__ */ jsx(ScoreBadge, { value: scoreValue(match), exact: true })
      ] }),
      ranked || data.matches.length > 1 ? /* @__PURE__ */ jsxs(Fragment, { children: [
        /* @__PURE__ */ jsxs("div", { className: "ranked-progress", children: [
          /* @__PURE__ */ jsx(Progress, { value: scoreValue(match) }),
          /* @__PURE__ */ jsxs("div", { children: [
            /* @__PURE__ */ jsxs("span", { children: [
              match.matched.length,
              " matched"
            ] }),
            /* @__PURE__ */ jsxs("span", { children: [
              match.missing.length,
              " missing"
            ] })
          ] })
        ] }),
        /* @__PURE__ */ jsxs("button", { type: "button", className: "expand-detail", "aria-expanded": expanded === match.jobId, onClick: () => setExpanded(expanded === match.jobId ? null : match.jobId), children: [
          expanded === match.jobId ? "Hide details" : "View analysis details",
          /* @__PURE__ */ jsx(Icon, { name: expanded === match.jobId ? "down" : "chevron", size: 16 })
        ] }),
        expanded === match.jobId && /* @__PURE__ */ jsx(MatchDetails, { match, request, resumeId: data.resumeId })
      ] }) : /* @__PURE__ */ jsx(MatchDetails, { match, request, resumeId: data.resumeId, full: true })
    ] }, match.jobId))
  ] }) }) });
}
function Analysis({ request, workspace, selected, setSelected, forceSave, setForceSave, refresh, refreshHistory, ranked, data, setData, notify }) {
  const [job, setJob] = useState("");
  const [nameEdit, setNameEdit] = useState(null);
  const [detectedName, setDetectedName] = useState("");
  const prefix = ranked ? "ranking-" : "analysis-";
  const [text, setText] = useState("");
  const [save, setSave] = useState(forceSave);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const resultRef = useRef(null);
  useEffect(() => {
    if (forceSave) {
      setSave(true);
      setForceSave(false);
    }
  }, [forceSave, setForceSave]);
  useEffect(() => {
    if (workspace && selected && !workspace.resumes.some((r) => String(r.id) === selected)) setSelected("");
  }, [workspace, selected, setSelected]);
  useEffect(() => {
    if (workspace && job && !workspace.jobs.some((j) => String(j.id) === job)) setJob("");
  }, [workspace, job]);
  function imported(value) {
    setText(value);
    setDetectedName(detectCandidateName(value));
    setNameEdit((previous) => previous?.trim() ? previous : null);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || uploading || !workspace) return;
    if (!workspace.jobs.length) {
      setNotice({ error: true, message: "Add a job before comparing your resume." });
      return;
    }
    const form = new URLSearchParams(new FormData(event.currentTarget));
    setBusy(true);
    setNotice({ busy: true, message: "Analyzing skills and job requirements\u2026" });
    try {
      const result = await request("/match", form);
      setData(result);
      setNotice({ message: result.matches.length + (result.matches.length === 1 ? " match" : " matches") + " added to history." });
      notify({ message: "Analysis completed successfully." });
      if (form.get("save") && !form.get("saved")) {
        setSave(false);
        try {
          await refresh();
          setSelected(String(result.resumeId));
        } catch {
          setNotice({ error: true, message: "Analysis and resume saved. Refresh to update the saved resume list." });
        }
      }
      void refreshHistory();
      if (window.matchMedia("(max-width: 900px)").matches) resultRef.current?.scrollIntoView({ block: "start" });
    } catch (e) {
      setNotice({ error: true, message: e.message });
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx(PageHeading, { eyebrow: ranked ? "OPPORTUNITY INTELLIGENCE" : "CAREER INTELLIGENCE", title: ranked ? "Job comparison" : "Resume analysis", action: /* @__PURE__ */ jsx(LinkButton, { page: "jobs", icon: "plus", children: "Add job description" }), children: ranked ? "Rank your resume against every saved job description and find your strongest opportunities." : "Understand how your skills align with a role and identify the gaps that matter." }),
    /* @__PURE__ */ jsxs("div", { className: "analysis-layout", children: [
      /* @__PURE__ */ jsx(Card, { title: ranked ? "Comparison setup" : "Analysis setup", subtitle: "Choose the resume and requirements to compare", icon: "document", children: /* @__PURE__ */ jsxs("form", { className: "form-stack", onSubmit: submit, children: [
        /* @__PURE__ */ jsxs("div", { className: "step-label", children: [
          /* @__PURE__ */ jsx("span", { children: "01" }),
          " RESUME"
        ] }),
        /* @__PURE__ */ jsx("label", { htmlFor: prefix + "resume-select", children: "Choose a resume" }),
        /* @__PURE__ */ jsxs("select", { id: prefix + "resume-select", name: "saved", value: selected, onChange: (e) => setSelected(e.target.value), disabled: busy || uploading, children: [
          /* @__PURE__ */ jsx("option", { value: "", children: "Upload or paste a new resume" }),
          workspace?.resumes.map((r) => /* @__PURE__ */ jsxs("option", { value: r.id, children: [
            r.name,
            " \xB7 #",
            r.id
          ] }, r.id))
        ] }),
        /* @__PURE__ */ jsxs("fieldset", { disabled: Boolean(selected) || busy, hidden: Boolean(selected), className: "form-stack", children: [
          /* @__PURE__ */ jsx("label", { htmlFor: prefix + "candidate-name", children: "Candidate name" }),
          /* @__PURE__ */ jsx("input", { id: prefix + "candidate-name", name: "name", maxLength: 120, value: nameEdit ?? detectedName, onChange: (e) => setNameEdit(e.target.value), placeholder: "e.g. Alex Morgan", required: true }),
          /* @__PURE__ */ jsx(Upload, { id: prefix + "resume-upload", request, disabled: busy || Boolean(selected), busy: uploading, setBusy: setUploading, onText: imported }),
          /* @__PURE__ */ jsxs("label", { htmlFor: prefix + "resume-text", children: [
            "Resume text ",
            /* @__PURE__ */ jsxs("small", { children: [
              text.length.toLocaleString(),
              " / 100,000"
            ] })
          ] }),
          /* @__PURE__ */ jsx("textarea", { id: prefix + "resume-text", name: "resume", rows: 5, value: text, maxLength: 1e5, onChange: (e) => setText(e.target.value), placeholder: "Paste your resume here or review extracted document text.", required: true }),
          text.length > 1e5 && /* @__PURE__ */ jsx(Notice, { notice: { error: true, message: "Shorten the resume to 100,000 characters." } }),
          /* @__PURE__ */ jsxs("label", { className: "checkbox-row", children: [
            /* @__PURE__ */ jsx("input", { type: "checkbox", name: "save", value: "yes", checked: save, onChange: (e) => setSave(e.target.checked) }),
            /* @__PURE__ */ jsx("span", { children: "Save this resume for future comparisons" })
          ] })
        ] }),
        selected && /* @__PURE__ */ jsxs("div", { className: "selected-resume", children: [
          /* @__PURE__ */ jsx(Icon, { name: "check", size: 18 }),
          /* @__PURE__ */ jsxs("div", { children: [
            /* @__PURE__ */ jsx("strong", { children: "Saved resume selected" }),
            /* @__PURE__ */ jsx("small", { children: "The saved document will be used for this analysis." })
          ] })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "step-label", children: [
          /* @__PURE__ */ jsx("span", { children: "02" }),
          " JOB REQUIREMENTS"
        ] }),
        ranked ? /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsx("input", { type: "hidden", name: "job", value: "" }),
          /* @__PURE__ */ jsxs("div", { className: "selected-resume", children: [
            /* @__PURE__ */ jsx(Icon, { name: "briefcase" }),
            /* @__PURE__ */ jsxs("div", { children: [
              /* @__PURE__ */ jsx("strong", { children: "All saved job descriptions" }),
              /* @__PURE__ */ jsxs("small", { children: [
                workspace?.jobs.length ?? 0,
                " roles will be compared and ranked."
              ] })
            ] })
          ] })
        ] }) : /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsx("label", { htmlFor: prefix + "job-select", children: "Job description" }),
          /* @__PURE__ */ jsxs("select", { id: prefix + "job-select", name: "job", value: job, onChange: (e) => setJob(e.target.value), disabled: busy, children: [
            /* @__PURE__ */ jsx("option", { value: "", children: "Rank all saved jobs" }),
            workspace?.jobs.map((j) => /* @__PURE__ */ jsxs("option", { value: j.id, children: [
              j.title,
              " \xB7 ",
              j.company
            ] }, j.id))
          ] })
        ] }),
        workspace?.jobs.length === 0 && /* @__PURE__ */ jsxs("div", { className: "inline-hint", children: [
          /* @__PURE__ */ jsx(Icon, { name: "alert", size: 17 }),
          " ",
          /* @__PURE__ */ jsxs("span", { children: [
            /* @__PURE__ */ jsx("a", { href: "#jobs", children: "Add a job description" }),
            " to start your first analysis."
          ] })
        ] }),
        /* @__PURE__ */ jsx(Button, { type: "submit", className: "wide-btn", icon: ranked ? "compare" : "scan", disabled: !workspace || busy || uploading || text.length > 1e5 && !selected, formNoValidate: workspace?.jobs.length === 0, children: busy ? "Analyzing\u2026" : ranked ? "Compare all jobs" : "Analyze resume" }),
        /* @__PURE__ */ jsx(Notice, { notice })
      ] }) }),
      /* @__PURE__ */ jsx(Results, { data, request, ranked, resultRef })
    ] })
  ] });
}
function Search({ value, setValue, placeholder }) {
  return /* @__PURE__ */ jsxs("div", { className: "search-field", children: [
    /* @__PURE__ */ jsx(Icon, { name: "search", size: 18 }),
    /* @__PURE__ */ jsx("input", { "aria-label": placeholder, placeholder, value, onChange: (e) => setValue(e.target.value) }),
    value && /* @__PURE__ */ jsx("button", { type: "button", className: "icon-btn", "aria-label": "Clear search", onClick: () => setValue(""), children: /* @__PURE__ */ jsx(Icon, { name: "close", size: 15 }) })
  ] });
}
function SavedResumes({ workspace, onReuse, onNew }) {
  const [query, setQuery] = useState("");
  const all = workspace?.resumes ?? [];
  const rows = all.filter((item) => (item.name + " " + item.id).toLowerCase().includes(query.toLowerCase()));
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx(PageHeading, { eyebrow: "YOUR DOCUMENT LIBRARY", title: "Saved resumes", action: /* @__PURE__ */ jsx(Button, { icon: "plus", onClick: onNew, children: "Add a resume" }), children: "Manage your saved resume references and reuse them for future analyses." }),
    /* @__PURE__ */ jsx(Card, { title: "Resume library", icon: "document", subtitle: all.length + " saved " + (all.length === 1 ? "resume" : "resumes"), action: /* @__PURE__ */ jsx(Search, { value: query, setValue: setQuery, placeholder: "Search resumes\u2026" }), children: !workspace ? /* @__PURE__ */ jsx(Skeleton, {}) : rows.length ? /* @__PURE__ */ jsx("div", { className: "resume-grid", children: rows.map((resume) => /* @__PURE__ */ jsxs("article", { className: "resume-card", children: [
      /* @__PURE__ */ jsxs("div", { className: "resume-card-top", children: [
        /* @__PURE__ */ jsx("span", { className: "file-icon", children: /* @__PURE__ */ jsx(Icon, { name: "document", size: 27 }) }),
        /* @__PURE__ */ jsxs("span", { className: "pill success", children: [
          /* @__PURE__ */ jsx(Icon, { name: "check", size: 13 }),
          " Saved"
        ] })
      ] }),
      /* @__PURE__ */ jsx("h3", { children: resume.name }),
      /* @__PURE__ */ jsxs("p", { children: [
        "Resume #",
        resume.id
      ] }),
      /* @__PURE__ */ jsx(Button, { variant: "secondary", icon: "scan", onClick: () => onReuse(resume.id), children: "Analyze resume" })
    ] }, resume.id)) }) : /* @__PURE__ */ jsx(Empty, { icon: "document", title: all.length ? "No matching resumes" : "No saved resumes yet", action: all.length ? /* @__PURE__ */ jsx(Button, { variant: "secondary", onClick: () => setQuery(""), children: "Clear search" }) : /* @__PURE__ */ jsx(Button, { icon: "plus", onClick: onNew, children: "Add a resume" }), children: all.length ? "Try a different candidate name or resume number." : "Analyze a resume with the save option selected to build your library." }) })
  ] });
}
function Jobs({ workspace, request, refresh, notify }) {
  const [jobEdits, setJobEdits] = useState({});
  const [jobDetails, setJobDetails] = useState({});
  const [description, setDescription] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [query, setQuery] = useState("");
  const [revision, setRevision] = useState(0);
  const all = workspace?.jobs ?? [];
  const jobs = all.filter((j) => (j.title + " " + j.company).toLowerCase().includes(query.toLowerCase()));
  function imported(text) {
    setDescription(text);
    setJobDetails(detectJobDetails(text));
    setJobEdits(({ title, company }) => ({ title: title?.trim() ? title : void 0, company: company?.trim() ? company : void 0 }));
  }
  async function submit(event) {
    event.preventDefault();
    if (saving || uploading || description.length > 2e4) return;
    const form = new URLSearchParams(new FormData(event.currentTarget));
    setSaving(true);
    setNotice(null);
    try {
      await request("/jobs", form);
      setJobEdits({});
      setJobDetails({});
      setDescription("");
      setRevision((r) => r + 1);
      setNotice({ message: "Job description saved." });
      notify({ message: "Job description saved." });
      try {
        await refresh();
      } catch {
        setNotice({ error: true, message: "Job saved. Refresh to update the list." });
      }
    } catch (e) {
      setNotice({ error: true, message: e.message });
    } finally {
      setSaving(false);
    }
  }
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx(PageHeading, { eyebrow: "YOUR OPPORTUNITIES", title: "Job descriptions", action: /* @__PURE__ */ jsx(LinkButton, { page: "comparison", icon: "compare", children: "Compare jobs" }), children: "Build a library of roles and requirements to compare against your resumes." }),
    /* @__PURE__ */ jsxs("div", { className: "jobs-layout", children: [
      /* @__PURE__ */ jsx(Card, { title: "Add a job description", subtitle: "Enter role details or import a document", icon: "plus", children: /* @__PURE__ */ jsxs("form", { className: "form-stack", onSubmit: submit, children: [
        /* @__PURE__ */ jsx("label", { htmlFor: "job-title", children: "Job title" }),
        /* @__PURE__ */ jsx("input", { id: "job-title", name: "title", maxLength: 120, value: jobEdits.title ?? jobDetails.title ?? "", onChange: (e) => setJobEdits((prev) => ({ ...prev, title: e.target.value })), placeholder: "e.g. Frontend Developer", required: true }),
        /* @__PURE__ */ jsx("label", { htmlFor: "company", children: "Company" }),
        /* @__PURE__ */ jsx("input", { id: "company", name: "company", maxLength: 120, value: jobEdits.company ?? jobDetails.company ?? "", onChange: (e) => setJobEdits((prev) => ({ ...prev, company: e.target.value })), placeholder: "Company name", required: true }),
        /* @__PURE__ */ jsx(Upload, { id: "job-upload", request, disabled: saving, busy: uploading, setBusy: setUploading, onText: imported }, revision),
        /* @__PURE__ */ jsxs("label", { htmlFor: "description", children: [
          "Job description or required skills ",
          /* @__PURE__ */ jsxs("small", { children: [
            description.length.toLocaleString(),
            " / 20,000"
          ] })
        ] }),
        /* @__PURE__ */ jsx("textarea", { id: "description", name: "description", rows: 7, maxLength: 2e4, value: description, onChange: (e) => setDescription(e.target.value), placeholder: "Paste the job description or list the required skills.", readOnly: saving || uploading, required: true }),
        description.length > 2e4 && /* @__PURE__ */ jsx(Notice, { notice: { error: true, message: "Shorten the description to 20,000 characters." } }),
        /* @__PURE__ */ jsx(Button, { icon: "plus", type: "submit", disabled: saving || uploading || description.length > 2e4, className: "wide-btn", children: saving ? "Saving\u2026" : "Save job description" }),
        /* @__PURE__ */ jsx(Notice, { notice })
      ] }) }),
      /* @__PURE__ */ jsx(Card, { title: "Job library", icon: "briefcase", subtitle: all.length + " saved job descriptions", action: /* @__PURE__ */ jsx(Search, { value: query, setValue: setQuery, placeholder: "Search jobs\u2026" }), children: !workspace ? /* @__PURE__ */ jsx(Skeleton, {}) : jobs.length ? /* @__PURE__ */ jsx("div", { className: "job-list", children: jobs.map((job) => /* @__PURE__ */ jsxs("article", { className: "job-row", children: [
        /* @__PURE__ */ jsx("span", { className: "file-icon", children: /* @__PURE__ */ jsx(Icon, { name: "briefcase" }) }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("h3", { children: job.title }),
          /* @__PURE__ */ jsxs("p", { children: [
            job.company,
            " \xB7 Job #",
            job.id
          ] })
        ] }),
        /* @__PURE__ */ jsx("span", { className: "pill success", children: "Saved" })
      ] }, job.id)) }) : /* @__PURE__ */ jsx(Empty, { icon: "briefcase", title: all.length ? "No matching jobs" : "No job descriptions yet", children: all.length ? "Try a different role or company." : "Add your first job description to start comparing resumes." }) })
    ] })
  ] });
}
function History({ history, notice, retry }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const rows = (history ?? []).map(parseHistory).filter((r) => (r.candidate + " " + r.title + " " + r.company).toLowerCase().includes(query.toLowerCase()) && (filter === "all" || scoreTone(r.score) === filter));
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx(PageHeading, { eyebrow: "YOUR CAREER JOURNEY", title: "Analysis history", action: /* @__PURE__ */ jsx(LinkButton, { page: "analysis", icon: "scan", variant: "primary", children: "New analysis" }), children: "Review your completed comparisons, match scores and skill insights." }),
    /* @__PURE__ */ jsxs(Card, { title: "All analyses", icon: "history", subtitle: (history?.length ?? 0) + " recorded comparisons", children: [
      /* @__PURE__ */ jsxs("div", { className: "table-controls", children: [
        /* @__PURE__ */ jsx(Search, { value: query, setValue: setQuery, placeholder: "Search candidate, job or company\u2026" }),
        /* @__PURE__ */ jsxs("select", { "aria-label": "Filter by match score", value: filter, onChange: (e) => setFilter(e.target.value), children: [
          /* @__PURE__ */ jsx("option", { value: "all", children: "All match scores" }),
          /* @__PURE__ */ jsx("option", { value: "success", children: "80\u2013100%" }),
          /* @__PURE__ */ jsx("option", { value: "warning", children: "50\u201379%" }),
          /* @__PURE__ */ jsx("option", { value: "danger", children: "Below 50%" }),
          /* @__PURE__ */ jsx("option", { value: "neutral", children: "N/A" })
        ] }),
        /* @__PURE__ */ jsx(Button, { variant: "secondary", icon: "history", onClick: retry, children: "Refresh" })
      ] }),
      /* @__PURE__ */ jsx(Notice, { notice }),
      !history && !notice?.error ? /* @__PURE__ */ jsx(Skeleton, {}) : rows.length ? /* @__PURE__ */ jsx(HistoryTable, { rows }) : /* @__PURE__ */ jsx(Empty, { icon: "history", title: history?.length ? "No matching analyses" : "No analyses yet", children: history?.length ? "Adjust your search or score filter." : "Run a resume analysis to start recording your results." })
    ] })
  ] });
}
function Workspace({ username, request, onLogout, signingOut, notify }) {
  const [page, setPage] = useState(activePage);
  const [workspace, setWorkspace] = useState(null);
  const [history, setHistory] = useState(null);
  const [notice, setNotice] = useState(null);
  const [historyNotice, setHistoryNotice] = useState(null);
  const [selected, setSelected] = useState("");
  const [forceSave, setForceSave] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [ranking, setRanking] = useState(null);
  async function refresh() {
    const result = await request("/workspace");
    setWorkspace(result);
    return result;
  }
  async function refreshHistory() {
    try {
      const result = await request("/history");
      setHistory(result);
      setHistoryNotice(null);
    } catch (e) {
      setHistoryNotice({ error: true, message: e.message });
    }
  }
  async function refreshAll() {
    setNotice(null);
    try {
      await refresh();
    } catch (e) {
      setNotice({ error: true, message: e.message });
    }
    await refreshHistory();
  }
  useEffect(() => {
    void refreshAll();
  }, []);
  useEffect(() => {
    const change = () => {
      setPage(activePage());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  function newResume() {
    setSelected("");
    setForceSave(true);
    go("analysis");
  }
  function reuse(id) {
    setSelected(String(id));
    setForceSave(false);
    go("analysis");
  }
  return /* @__PURE__ */ jsxs(Shell, { username, page, onLogout, signingOut, children: [
    page === "overview" && /* @__PURE__ */ jsx(Overview, { username, workspace, history, notice: notice || historyNotice, retry: refreshAll, newResume }),
    page !== "overview" && notice?.error && /* @__PURE__ */ jsxs("div", { className: "global-error", children: [
      /* @__PURE__ */ jsx(Notice, { notice }),
      /* @__PURE__ */ jsx(Button, { variant: "secondary", onClick: refreshAll, children: "Retry" })
    ] }),
    /* @__PURE__ */ jsx("div", { hidden: page !== "analysis", children: /* @__PURE__ */ jsx(Analysis, { request, workspace, selected, setSelected, forceSave, setForceSave, refresh, refreshHistory, data: analysis, setData: setAnalysis, notify }) }),
    page === "resumes" && /* @__PURE__ */ jsx(SavedResumes, { workspace, onReuse: reuse, onNew: newResume }),
    page === "jobs" && /* @__PURE__ */ jsx(Jobs, { request, workspace, refresh, notify }),
    /* @__PURE__ */ jsx("div", { hidden: page !== "comparison", children: /* @__PURE__ */ jsx(Analysis, { request, workspace, selected, setSelected, forceSave: false, setForceSave, refresh, refreshHistory, ranked: true, data: ranking, setData: setRanking, notify }, "ranking") }),
    page === "history" && /* @__PURE__ */ jsx(History, { history, notice: historyNotice, retry: refreshHistory })
  ] });
}
function CareerApp({ request = apiRequest }) {
  const [username, setUsername] = useState(null);
  const [notice, setNotice] = useState(null);
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    const ended = () => {
      setUsername("");
      setNotice({ message: "Your session ended. Sign in to continue." });
    };
    window.addEventListener("session-ended", ended);
    request("/session").then((s) => setUsername(s.username)).catch((e) => {
      setNotice({ error: true, message: e.message });
      setUsername("");
    });
    return () => window.removeEventListener("session-ended", ended);
  }, [request]);
  useEffect(() => {
    if (!notice || notice.error || !username) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice, username]);
  async function logout() {
    setSigningOut(true);
    try {
      await request("/logout", new URLSearchParams());
      setUsername("");
      setNotice(null);
    } catch (e) {
      setNotice({ error: true, message: e.message });
    } finally {
      setSigningOut(false);
    }
  }
  function signedIn(name) {
    setNotice(null);
    setUsername(name);
    go("overview");
  }
  return /* @__PURE__ */ jsx("div", { className: "app", children: username === null ? /* @__PURE__ */ jsxs("div", { className: "checking-session", children: [
    /* @__PURE__ */ jsx(Brand, {}),
    /* @__PURE__ */ jsx("span", { className: "spinner" }),
    /* @__PURE__ */ jsx("p", { children: "Preparing your workspace\u2026" })
  ] }) : username ? /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx(Workspace, { username, request, onLogout: logout, signingOut, notify: setNotice }),
    notice && /* @__PURE__ */ jsxs("div", { className: "toast", children: [
      /* @__PURE__ */ jsx(Notice, { notice }),
      /* @__PURE__ */ jsx("button", { className: "icon-btn", "aria-label": "Dismiss notification", onClick: () => setNotice(null), children: /* @__PURE__ */ jsx(Icon, { name: "close" }) })
    ] })
  ] }) : /* @__PURE__ */ jsx(Auth, { request, onSuccess: signedIn, notice, onNotice: setNotice }) });
}

// web/src/main.jsx
import { jsx as jsx2 } from "./react-runtime.js";
createRoot(document.getElementById("root")).render(/* @__PURE__ */ jsx2(CareerApp, {}));
