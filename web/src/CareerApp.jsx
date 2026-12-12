import { useEffect, useRef, useState } from 'react';
import { detectCandidateName, detectJobDetails } from './document-details.mjs';
import { displayScore, parseHistory, scoreTone, summarize } from './analytics.mjs';

export async function apiRequest(path, body) {
  const response = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'X-Resume-Matcher': '1' }, body,
  });
  if (!response.ok) {
    if (response.status === 401 && !['/login', '/register'].includes(path)) window.dispatchEvent(new Event('session-ended'));
    const message = await response.text();
    throw new Error(message === 'Could not read or write a local file. Check the project folder.'
      ? 'Could not read or write the requested file. Please try again.' : message || 'The request failed.');
  }
  return response.headers.get('Content-Type')?.startsWith('application/json') ? response.json() : response.text();
}

const navigation = [
  ['overview', 'Overview', 'grid'],
  ['analysis', 'Resume Analysis', 'scan'],
  ['resumes', 'Saved Resumes', 'document'],
  ['jobs', 'Job Descriptions', 'briefcase'],
  ['comparison', 'Job Comparison', 'compare'],
  ['history', 'Analysis History', 'history'],
];
const titles = Object.fromEntries(navigation.map(([key, label]) => [key, label]));
function activePage() {
  const hash = window.location.hash.slice(1);
  return hash === 'workspace' ? 'analysis' : titles[hash] ? hash : 'overview';
}
function go(page) { window.location.hash = page; }
const scoreValue = match => match.progress >= 0 && Number.isFinite(match.progress) ? match.progress : null;
const skillList = values => Array.isArray(values) ? values : [];

function Icon({ name, size = 20, ...props }) {
  const paths = {
    logo: <><path d="M4 19V9l8-5 8 5v10"/><path d="m7 14 3 3 7-8"/><path d="M4 19h16"/></>,
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></>,
    scan: <><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3M6 12h12"/><path d="M9 8h6m-6 8h6"/></>,
    document: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8m-8 4h5"/></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12a23 23 0 0 0 18 0M10 13h4"/></>,
    compare: <><path d="M4 7h16M4 17h16M8 3 4 7l4 4m8 2 4 4-4 4"/></>,
    history: <><path d="M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l4 2"/></>,
    chart: <><path d="M3 3v18h18M7 15l4-5 4 3 6-7"/><path d="M17 6h4v4"/></>,
    target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
    upload: <><path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>,
    logout: <><path d="M10 4H5v16h5m-1-8h12m-4-4 4 4-4 4"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
    chevron: <path d="m9 18 6-6-6-6"/>,
    down: <path d="m6 9 6 6 6-6"/>,
    menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
    collapse: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m7-11-3 3 3 3"/></>,
    search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></>,
    eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
    eyeOff: <><path d="m3 3 18 18M9 6.5a12 12 0 0 1 3-.5c6.5 0 10 6 10 6a16 16 0 0 1-3 3.5M6 8A15 15 0 0 0 2 12s3.5 6 10 6a11 11 0 0 0 4-.7"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    alert: <><circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3h.01"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    spark: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/></>,
    shield: <><path d="M12 3 4 6v6c0 4 4 7 8 9 4-2 8-5 8-9V6z"/><path d="m9 12 2 2 4-4"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    list: <><path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.document}</svg>;
}

function Brand({ compact = false }) {
  return <a className="brand" href="#overview" aria-label="Smart Resume Analyzer And Job Matcher">
    <span className="brand-symbol"><Icon name="logo" size={25}/></span>
    {!compact && <span className="brand-copy"><strong>Smart Resume Analyzer</strong><small>AND JOB MATCHER</small></span>}
  </a>;
}
function Button({ children, icon, variant = 'primary', className = '', ...props }) {
  return <button className={'btn ' + variant + ' ' + className} {...props}>{icon && <Icon name={icon} size={17}/>}<span>{children}</span></button>;
}
function LinkButton({ page, children, icon, variant = 'secondary' }) {
  return <a className={'btn ' + variant} href={'#' + page}>{icon && <Icon name={icon} size={17}/>}<span>{children}</span></a>;
}
function Notice({ notice, id }) {
  if (!notice) return null;
  return <div id={id} className={'notice ' + (notice.error ? 'error' : notice.busy ? 'busy' : 'ok')} role={notice.error ? 'alert' : 'status'}>
    {notice.busy ? <span className="spinner"/> : <Icon name={notice.error ? 'alert' : 'check'} size={17}/>}
    <span>{notice.message}</span>
  </div>;
}
function Empty({ icon = 'document', title, children, action }) {
  return <div className="empty"><span className="empty-icon"><Icon name={icon} size={26}/></span><h3>{title}</h3><p>{children}</p>{action}</div>;
}
function Card({ title, icon, subtitle, action, children, className = '' }) {
  return <section className={'card ' + className}>
    {title && <div className="card-head"><div className="card-heading">{icon && <span className="section-icon"><Icon name={icon} size={19}/></span>}<div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>{action}</div>}
    {children}
  </section>;
}
function PageHeading({ eyebrow, title, children, action }) {
  return <header className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1><p>{children}</p></div>{action && <div className="heading-actions">{action}</div>}</header>;
}
function Skeleton({ rows = 3 }) {
  return <div className="skeleton-list" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton"/>)}</div>;
}

function Shell({ username, page, onLogout, signingOut, children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  useEffect(() => { setMobile(false); }, [page]);
  useEffect(() => {
    if (!mobile) return;
    const close = event => { if (event.key === 'Escape') setMobile(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [mobile]);
  return <div className={'shell ' + (collapsed ? 'sidebar-collapsed ' : '') + (mobile ? 'mobile-open' : '')}>
    <a href="#main-content" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}>Skip to content</a>
    {mobile && <button className="mobile-overlay" aria-label="Close navigation" onClick={() => setMobile(false)}/>}
    <aside className="sidebar" aria-label="Sidebar">
      <button type="button" className="icon-btn collapse-toggle" title={collapsed ? 'Expand navigation' : 'Collapse navigation'} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={!collapsed} aria-controls="sidebar-navigation" onClick={() => setCollapsed(value => !value)}><Icon name="chevron" size={17}/></button>
      <div className="sidebar-brand"><Brand compact={collapsed && !mobile}/><button type="button" className="icon-btn mobile-close" aria-label="Close navigation" onClick={() => setMobile(false)}><Icon name="close"/></button></div>
      <nav id="sidebar-navigation" className="nav" aria-label="Main navigation"><p className="nav-label">WORKSPACE</p>{navigation.map(([key, label, icon]) => <a key={key} href={'#' + key} className={'nav-link ' + (page === key ? 'active' : '')} aria-current={page === key ? 'page' : undefined} title={label}><Icon name={icon} size={20}/><span>{label}</span>{page === key && <i className="nav-indicator"/>}</a>)}</nav>
      <div className="sidebar-bottom"><div className="profile"><div className="profile-summary" title={username + " - Career workspace"}><span className="avatar" aria-hidden="true">{username.slice(0, 1).toUpperCase()}</span><span className="profile-name"><strong>{username}</strong><small>Career workspace</small></span></div></div><button className="nav-link logout-link" onClick={onLogout} disabled={signingOut} title="Sign out"><Icon name="logout"/><span>{signingOut ? 'Signing out…' : 'Sign out'}</span></button></div>
    </aside>
    <div className="shell-content">

      <main className="main-content" id="main-content" tabIndex={-1}><button type="button" className="icon-btn mobile-menu" aria-label="Open navigation" aria-expanded={mobile} onClick={() => setMobile(true)}><Icon name="menu"/></button>{children}</main>
    </div>
  </div>;
}

function Auth({ request, onSuccess, onNotice, notice }) {
  const [register, setRegister] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault(); if (busy) return;
    const form = new URLSearchParams(new FormData(event.currentTarget));
    setBusy(true); setError(null); onNotice(null);
    try { const session = await request(register ? '/register' : '/login', form); onSuccess(session.username); }
    catch (e) { setError({ message: e.message, error: true }); }
    finally { setBusy(false); }
  }
  return <div className="auth-shell"><section className="auth-visual"><Brand/><div className="auth-hero"><span className="auth-kicker"><Icon name="spark" size={16}/> CAREER INTELLIGENCE</span><h1>Find the fit.<br/><em>Own your future.</em></h1><p>Turn your resume into a clear view of your strengths, skill gaps and the opportunities that align.</p>
    <div className="auth-art" aria-hidden="true"><div className="art-grid"/><div className="art-panel"><span><Icon name="document" size={19}/> Resume insights</span><div className="art-main"><div className="art-ring"><Icon name="target" size={45}/></div><div><strong>Readiness, refined.</strong><small>Skills • Requirements • Opportunities</small><i/><i/><i/></div></div><div className="art-tags"><span><Icon name="check" size={13}/> Matched skills</span><span><Icon name="chart" size={13}/> Growth areas</span></div></div><div className="art-float"><Icon name="spark" size={26}/><div><strong>Know your next step</strong><small>Built for meaningful decisions</small></div></div></div>
    </div><p className="auth-footer"><Icon name="shield" size={17}/> Your career journey, made clearer.</p></section>
    <section className="auth-form-side"><div className="auth-top"><span className="auth-mobile-brand"><Brand/></span></div><div className="auth-form-wrap"><span className="eyebrow">YOUR CAREER WORKSPACE</span><h2>{register ? 'Create your account' : 'Welcome back'}</h2><p className="auth-description">{register ? 'Start discovering your career fit.' : 'Sign in to continue to your career workspace.'}</p><Notice notice={notice}/>
    <form className="form-stack" onSubmit={submit} key={register ? 'register' : 'login'}>
      <label htmlFor="username">Username</label><input id="username" name="username" placeholder="Enter your username" autoComplete="username" minLength={3} maxLength={32} required/>
      <label htmlFor="password">Password</label><div className="password-field"><input id="password" name="password" placeholder="Enter your password" type={visible ? 'text' : 'password'} minLength={8} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} required/><button type="button" className="icon-btn" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}><Icon name={visible ? 'eyeOff' : 'eye'} size={19}/></button></div>
      {register && <small className="field-hint">Use at least 8 characters. Usernames allow letters, digits, dots, underscores and hyphens.</small>}
      <Notice notice={error}/><Button type="submit" disabled={busy} className="wide-btn" icon={busy ? undefined : 'arrow'}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</Button>
    </form><p className="auth-switch">{register ? 'Already have an account?' : 'New to Smart Resume Analyzer?'} <button onClick={() => { setRegister(!register); setError(null); setVisible(false); }} disabled={busy}>{register ? 'Sign in' : 'Create account'}</button></p></div><p className="auth-bottom">Smart Resume Analyzer And Job Matcher</p></section></div>;
}

function Score({ value, large = false }) {
  const tone = scoreTone(value);
  const amount = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  return <div className={'score-ring ' + tone + (large ? ' large' : '')} role="img" aria-label={value === null ? 'Match score not available' : displayScore(value, 2) + ' match score'}>
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51" className="ring-track"/><circle cx="60" cy="60" r="51" className="ring-value" strokeDasharray={String(amount * 3.2044) + ' 320.44'} transform="rotate(-90 60 60)"/></svg><div><strong>{value === null ? 'N/A' : displayScore(value, large ? 2 : 0)}</strong><span>Match score</span></div>
  </div>;
}
function ScoreBadge({ value, exact = false }) {
  return <span className={'score-badge ' + scoreTone(value)}>{displayScore(value, exact ? 2 : 0)}</span>;
}
function Progress({ value, label = 'Match score' }) {
  return <progress className={'progress ' + scoreTone(value)} aria-label={value === null ? label + ' unavailable' : label} max={100} value={value ?? 0}/>;
}
function Skills({ items, type = 'neutral' }) {
  return items.length ? <div className="skill-tags">{items.map(skill => <span key={skill} className={'skill ' + type}>{type === 'success' && <Icon name="check" size={12}/>} {skill}</span>)}</div> : <span className="muted">None</span>;
}
function TrendChart({ rows, average }) {
  if (!rows.length) return <Empty icon="chart" title="No score trends yet">Complete an analysis with recognized job skills to see your match score history.</Empty>;
  const width = 580, height = 190, x0 = 36, y0 = 10, chartW = 522, chartH = 142;
  const coordinates = rows.map((r, i) => [x0 + (rows.length === 1 ? chartW / 2 : chartW * i / (rows.length - 1)), y0 + chartH * (1 - r.score / 100)]);
  const path = coordinates.map(([x,y], i) => (i ? 'L' : 'M') + x + ',' + y).join(' ');
  const area = path + ' L' + coordinates.at(-1)[0] + ',' + (y0+chartH) + ' L' + coordinates[0][0] + ',' + (y0+chartH) + ' Z';
  return <div className="chart-content"><div className="chart-stat"><strong>{displayScore(average, 1)}</strong><span>Average recorded score</span></div><svg className="trend-chart" viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label={'Match score trend for ' + rows.length + ' recent analyses'}>
    <defs><linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-turquoise)" stopOpacity=".20"/><stop offset="100%" stopColor="var(--chart-turquoise)" stopOpacity=".015"/></linearGradient></defs>
    {[100,75,50,25,0].map(tick => <g key={tick}><text x={2} y={y0 + chartH * (1 - tick/100) + 4}>{tick}%</text><line x1={x0} y1={y0 + chartH * (1 - tick/100)} x2={x0+chartW} y2={y0 + chartH * (1 - tick/100)}/></g>)}
    {rows.length > 1 && <path d={area} fill="url(#trend-fill)"/>}<path d={path} fill="none" stroke="var(--chart-turquoise)" strokeWidth="2.7" strokeLinejoin="round"/>
    {coordinates.map(([x,y], i) => <circle key={i} cx={x} cy={y} r="4.5" className="chart-point"><title>{rows[i].time + ': ' + displayScore(rows[i].score, 2)}</title></circle>)}
    {coordinates.filter((_,i) => i === 0 || i === coordinates.length - 1 || coordinates.length > 4 && i === Math.floor(coordinates.length / 2)).map(([x], i, arr) => <text key={x} x={x} y={height-10} textAnchor={i === 0 && arr.length > 1 ? 'start' : i === arr.length-1 && arr.length > 1 ? 'end' : 'middle'}>{rows[coordinates.findIndex(p => p[0] === x)].time.slice(0,10)}</text>)}
  </svg><div className="chart-legend"><span/> Recent numeric match scores <small>Oldest to newest</small></div></div>;
}
function Metrics({ stats, workspace, history, notice }) {
  const metrics = [
    ['Saved resumes', stats.resumes, 'document', 'blue', 'Available for reuse'],
    ['Job descriptions', stats.jobs, 'briefcase', 'turquoise', 'In your workspace'],
    ['Average match score', displayScore(stats.average, 1), 'target', 'green', 'Recognized requirements'],
    ['Analyses completed', stats.analyses, 'chart', 'amber', 'Recorded comparisons'],
  ];
  return <div className="metrics-grid">{metrics.map(([label, value, icon, style, hint], index) => <div className="metric card" key={label}><div className="metric-top"><span>{label}</span><span className={'metric-icon ' + style}><Icon name={icon} size={20}/></span></div>{!(index < 2 ? workspace : history) ? (notice?.error ? <strong>—</strong> : <div className="skeleton metric-skeleton"/>) : <strong>{value}</strong>}<small>{hint}</small></div>)}</div>;
}
function HistoryTable({ rows, minimal = false }) {
  const [expanded, setExpanded] = useState(null);
  return <div className="table-wrap"><table className="data-table"><thead><tr><th>Candidate / resume</th><th>Job opportunity</th><th>Match</th><th>Date &amp; time</th>{!minimal && <th>Status</th>}<th><span className="sr-only">Details</span></th></tr></thead><tbody>
    {rows.map((row, index) => <HistoryRow key={row.id + ':' + index} row={row} minimal={minimal} expanded={expanded === index} onExpand={() => setExpanded(expanded === index ? null : index)}/>)}
  </tbody></table></div>;
}
function HistoryRow({ row, minimal, expanded, onExpand }) {
  return <><tr><td><div className="table-person"><span className="mini-avatar">{row.candidate.slice(0,1).toUpperCase()}</span><strong>{row.candidate}</strong></div></td><td><strong>{row.title}</strong><small>{row.company || '—'}</small></td><td><ScoreBadge value={row.score} exact/></td><td><span>{row.time ? row.time.slice(0,10) : '—'}</span><small>{row.time ? row.time.slice(11) + ' IST' : ''}</small></td>{!minimal && <td><span className="completed"><Icon name="check" size={13}/> Completed</span></td>}<td><button className="icon-btn" type="button" title="Analysis details" aria-label={'Details for ' + row.title} aria-expanded={expanded} onClick={onExpand}><Icon name={expanded ? 'down' : 'chevron'} size={17}/></button></td></tr>
    {expanded && <tr className="detail-row"><td colSpan={minimal ? 5 : 6}><div className="history-detail"><div><h4>Matched skills</h4><Skills items={row.matched} type="success"/></div><div><h4>Missing skills</h4><Skills items={row.missing} type="warning"/></div>{!row.time && <p>{row.raw}</p>}</div></td></tr>}</>;
}
function Overview({ username, workspace, history, notice, retry, newResume }) {
  const stats = summarize(workspace, history);
  return <><PageHeading eyebrow="YOUR CAREER AT A GLANCE" title={'Welcome back, ' + username + '.'} action={<LinkButton variant="primary" page="analysis" icon="scan">Analyze resume</LinkButton>}>Explore your career fit, discover opportunities and track your progress.</PageHeading>
  <section className="welcome-banner"><div><span className="banner-kicker"><Icon name="spark" size={15}/> CAREER WORKSPACE</span><h2>Make every application count.</h2><p>Compare your experience with real job requirements and take the next step with clarity.</p><div className="banner-actions"><Button icon="plus" variant="banner-btn" onClick={newResume}>Add a resume</Button><LinkButton page="jobs" variant="banner-secondary" icon="briefcase">Add a job</LinkButton></div></div><div className="banner-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/><span className="banner-icon"><Icon name="target" size={62}/></span><span className="banner-chip chip-one"><Icon name="check" size={19}/></span><span className="banner-chip chip-two"><Icon name="chart" size={21}/></span></div></section>
  <Notice notice={notice}/>{notice?.error && <Button variant="secondary" onClick={retry} icon="history">Retry loading</Button>}
  <Metrics stats={stats} workspace={workspace} history={history} notice={notice}/>
  <div className="overview-grid"><Card title="Match score trend" subtitle="Performance across recent comparisons" icon="chart" action={<span className="pill"><Icon name="clock" size={13}/> Recent</span>}>{!history && !notice?.error ? <Skeleton/> : <TrendChart rows={stats.trend} average={stats.average}/>}</Card>
    <Card title="Best opportunities" subtitle="Highest scores recorded in history" icon="target" action={<a className="text-link" href="#comparison">Compare <Icon name="arrow" size={15}/></a>}>{!history && !notice?.error ? <Skeleton/> : stats.best.length ? <div className="opportunity-list">{stats.best.map((row,i) => <div className="opportunity" key={row.title + row.company}><span className="rank-number">{String(i+1).padStart(2,'0')}</span><div><strong>{row.title}</strong><small>{row.company}</small><Progress value={row.score}/></div><ScoreBadge value={row.score}/></div>)}</div> : <Empty icon="target" title="Discover your best fit">Analyze a resume against saved jobs to uncover your top matches.</Empty>}</Card></div>
  <Card title="Recent analysis activity" subtitle="Latest results across your workspace" icon="history" action={<a className="text-link" href="#history">View history <Icon name="arrow" size={16}/></a>}>{!history && !notice?.error ? <Skeleton/> : stats.recent.length ? <HistoryTable rows={stats.recent} minimal/> : <Empty icon="history" title="No analyses yet" action={<LinkButton page="analysis" icon="scan">Start an analysis</LinkButton>}>Your recent comparisons will appear here.</Empty>}</Card></>;
}

function Upload({ id, request, disabled, busy, setBusy, onText }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const [file, setFile] = useState(null);
  const [notice, setNotice] = useState(null);
  async function read(chosen) {
    if (!chosen || disabled || busy) return;
    const ext = chosen.name.split('.').pop().toLowerCase();
    setFile(null);
    if (!['pdf','docx'].includes(ext) || chosen.size > 5 * 1024 * 1024 || chosen.size === 0) {
      if (input.current) input.current.value = '';
      setNotice({ error: true, message: 'Choose a non-empty PDF or DOCX file up to 5 MB.' }); return;
    }
    setBusy(true); setNotice({ busy: true, message: 'Reading ' + chosen.name + '…' });
    try { const text = await request('/extract?' + ext, chosen); onText(text); setFile(chosen); setNotice({ message: 'Document imported. Review the extracted text below.' }); }
    catch (e) { if (input.current) input.current.value = ''; setNotice({ error: true, message: e.message }); }
    finally { setBusy(false); }
  }
  return <div className="upload-area"><div className={'dropzone ' + (drag ? 'dragging ' : '') + (disabled || busy ? 'disabled' : '')} onDragOver={e => {e.preventDefault(); if (!disabled && !busy) setDrag(true);}} onDragLeave={() => setDrag(false)} onDrop={e => {e.preventDefault();setDrag(false);if (input.current) input.current.value='';read(e.dataTransfer.files[0]);}}>
    <span className="upload-icon"><Icon name="upload" size={23}/></span><strong>Drag and drop your document</strong><small>PDF or DOCX · up to 5 MB</small><label htmlFor={id} className="btn secondary upload-button">Browse files</label><input ref={input} id={id} type="file" accept=".pdf,.docx" disabled={disabled || busy} aria-describedby={id + '-status'} onChange={e => read(e.target.files[0])}/></div>
    {file && <div className="file-preview"><span className="section-icon"><Icon name="document"/></span><div><strong>{file.name}</strong><small>{Math.max(1,Math.ceil(file.size/1024))} KB · {file.name.split('.').pop().toUpperCase()} · Text extracted</small></div><Icon name="check" size={19}/></div>}<Notice id={id + '-status'} notice={notice}/></div>;
}

function ReportActions({ request, match, resumeId }) {
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(null);
  async function save() {
    setBusy(true); setNotice(null);
    try { await request('/report', new URLSearchParams({saved: String(resumeId), job: String(match.jobId), report: match.report})); setNotice({ message: resumeId ? 'Resume report updated.' : 'Report saved.' }); }
    catch (e) { setNotice({ error:true,message:e.message }); }
    finally { setBusy(false); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([match.report],{type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a'); link.href=url; link.download='match-report.txt'; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <><div className="report-actions"><Button variant="secondary" icon="download" onClick={download}>Download report</Button><Button variant="secondary" icon="document" disabled={busy} onClick={save}>{busy ? 'Saving…' : resumeId ? 'Append to report' : 'Save report'}</Button></div><Notice notice={notice}/></>;
}
function MatchDetails({ match, resumeId, request, full = false }) {
  const score = scoreValue(match);
  return <div className="match-details"><div className="score-summary"><Score value={score} large={full}/><div><span className="eyebrow">REQUIRED SKILLS COVERAGE</span><h3>{match.matched.length} of {match.requiredCount} matched</h3><p>{score === null ? 'No recognizable required skills.' : 'Based on the recognized skills in this job description.'}</p><Progress value={score} label="Required skills coverage"/></div></div>
    <div className="skills-group"><div><h4><span className="skill-dot success"/> Matched skills <small>{match.matched.length}</small></h4><Skills items={skillList(match.matched)} type="success"/></div><div><h4><span className="skill-dot warning"/> Missing skills <small>{match.missing.length}</small></h4><Skills items={skillList(match.missing)} type="warning"/></div></div>
    <div className="recommendation"><Icon name="spark" size={20}/><div><strong>Application insight</strong><p>{match.recommendation}</p></div></div><ReportActions request={request} match={match} resumeId={resumeId}/></div>;
}
function Results({ data, request, ranked, resultRef }) {
  const [expanded,setExpanded] = useState(null);
  useEffect(()=>{setExpanded(data?.matches?.[0]?.jobId ?? null);},[data]);
  return <div className="results-column" ref={resultRef}>
    <Card title={ranked ? 'Ranked opportunities' : 'Analysis results'} subtitle={data ? data.name + (data.resumeId ? ' · Resume #' + data.resumeId : '') : 'Your career insight starts here'} icon={ranked ? 'compare' : 'target'}>
      {!data ? <Empty icon="scan" title="Ready when you are">Select a resume and {ranked ? 'compare it with all saved jobs' : 'choose a job description'} to discover your match score and skill gaps.</Empty> : <><div className="results-meta"><span>{data.matches.length} {data.matches.length === 1 ? 'opportunity' : 'opportunities'}</span><span className="completed"><Icon name="check" size={14}/> Analysis complete</span></div><div className="detected"><h4>Skills detected in resume</h4><Skills items={data.skills}/></div>
      {data.matches.map((match,index) => <article className={'match-card ' + (index === 0 && scoreValue(match) !== null && data.matches.length > 1 ? 'top-match' : '')} key={match.jobId}><div className="match-title"><div className="match-company-icon"><Icon name="briefcase" size={21}/></div><div><h3>{match.title}</h3><p>{match.company}</p>{index === 0 && scoreValue(match) !== null && data.matches.length > 1 && <span className="best-label"><Icon name="spark" size={12}/> TOP MATCH</span>}</div><ScoreBadge value={scoreValue(match)} exact/></div>
      {ranked || data.matches.length > 1 ? <><div className="ranked-progress"><Progress value={scoreValue(match)}/><div><span>{match.matched.length} matched</span><span>{match.missing.length} missing</span></div></div><button type="button" className="expand-detail" aria-expanded={expanded === match.jobId} onClick={()=>setExpanded(expanded === match.jobId ? null : match.jobId)}>{expanded === match.jobId ? 'Hide details' : 'View analysis details'}<Icon name={expanded === match.jobId ? 'down' : 'chevron'} size={16}/></button>{expanded === match.jobId && <MatchDetails match={match} request={request} resumeId={data.resumeId}/>}</> : <MatchDetails match={match} request={request} resumeId={data.resumeId} full/>}</article>)}</>}
    </Card>
  </div>;
}
function Analysis({ request, workspace, selected, setSelected, forceSave, setForceSave, refresh, refreshHistory, ranked, data, setData, notify }) {
  const [job,setJob] = useState('');
  const [nameEdit,setNameEdit] = useState(null);
  const [detectedName,setDetectedName] = useState('');
  const prefix = ranked ? 'ranking-' : 'analysis-';
  const [text,setText] = useState('');
  const [save,setSave] = useState(forceSave);
  const [uploading,setUploading] = useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(null);
  const resultRef = useRef(null);
  useEffect(()=>{if(forceSave){setSave(true);setForceSave(false);}},[forceSave,setForceSave]);
  useEffect(()=>{if(workspace && selected && !workspace.resumes.some(r=>String(r.id)===selected)) setSelected('');},[workspace,selected,setSelected]);
  useEffect(()=>{if(workspace && job && !workspace.jobs.some(j=>String(j.id)===job)) setJob('');},[workspace,job]);
  function imported(value) { setText(value); setDetectedName(detectCandidateName(value)); setNameEdit(previous => previous?.trim() ? previous : null); }
  async function submit(event) {
    event.preventDefault(); if (busy || uploading || !workspace) return;
    if (!workspace.jobs.length) {setNotice({error:true,message:'Add a job before comparing your resume.'});return;}
    const form = new URLSearchParams(new FormData(event.currentTarget));
    setBusy(true);setNotice({busy:true,message:'Analyzing skills and job requirements…'});
    try {
      const result = await request('/match',form);
      setData(result); setNotice({message: result.matches.length + (result.matches.length===1?' match':' matches') + ' added to history.'}); notify({message:'Analysis completed successfully.'});
      if (form.get('save') && !form.get('saved')) {
        setSave(false);
        try { await refresh(); setSelected(String(result.resumeId)); }
        catch { setNotice({error:true,message:'Analysis and resume saved. Refresh to update the saved resume list.'}); }
      }
      void refreshHistory();
      if (window.matchMedia('(max-width: 900px)').matches) resultRef.current?.scrollIntoView({block:'start'});
    } catch(e) {setNotice({error:true,message:e.message});}
    finally {setBusy(false);}
  }
  return <><PageHeading eyebrow={ranked ? 'OPPORTUNITY INTELLIGENCE' : 'CAREER INTELLIGENCE'} title={ranked ? 'Job comparison' : 'Resume analysis'} action={<LinkButton page="jobs" icon="plus">Add job description</LinkButton>}>{ranked ? 'Rank your resume against every saved job description and find your strongest opportunities.' : 'Understand how your skills align with a role and identify the gaps that matter.'}</PageHeading>
    <div className="analysis-layout"><Card title={ranked ? 'Comparison setup' : 'Analysis setup'} subtitle="Choose the resume and requirements to compare" icon="document">
      <form className="form-stack" onSubmit={submit}>
        <div className="step-label"><span>01</span> RESUME</div>
        <label htmlFor={prefix + "resume-select"}>Choose a resume</label><select id={prefix + "resume-select"} name="saved" value={selected} onChange={e=>setSelected(e.target.value)} disabled={busy || uploading}><option value="">Upload or paste a new resume</option>{workspace?.resumes.map(r=><option key={r.id} value={r.id}>{r.name} · #{r.id}</option>)}</select>
        <fieldset disabled={Boolean(selected)||busy} hidden={Boolean(selected)} className="form-stack">
          <label htmlFor={prefix + "candidate-name"}>Candidate name</label><input id={prefix + "candidate-name"} name="name" maxLength={120} value={nameEdit ?? detectedName} onChange={e=>setNameEdit(e.target.value)} placeholder="e.g. Alex Morgan" required/>
          <Upload id={prefix + "resume-upload"} request={request} disabled={busy||Boolean(selected)} busy={uploading} setBusy={setUploading} onText={imported}/>
          <label htmlFor={prefix + "resume-text"}>Resume text <small>{text.length.toLocaleString()} / 100,000</small></label><textarea id={prefix + "resume-text"} name="resume" rows={5} value={text} maxLength={100000} onChange={e=>setText(e.target.value)} placeholder="Paste your resume here or review extracted document text." required/>
          {text.length>100000&&<Notice notice={{error:true,message:'Shorten the resume to 100,000 characters.'}}/>}<label className="checkbox-row"><input type="checkbox" name="save" value="yes" checked={save} onChange={e=>setSave(e.target.checked)}/><span>Save this resume for future comparisons</span></label>
        </fieldset>
        {selected && <div className="selected-resume"><Icon name="check" size={18}/><div><strong>Saved resume selected</strong><small>The saved document will be used for this analysis.</small></div></div>}
        <div className="step-label"><span>02</span> JOB REQUIREMENTS</div>
        {ranked ? <><input type="hidden" name="job" value=""/><div className="selected-resume"><Icon name="briefcase"/><div><strong>All saved job descriptions</strong><small>{workspace?.jobs.length ?? 0} roles will be compared and ranked.</small></div></div></> : <><label htmlFor={prefix + "job-select"}>Job description</label><select id={prefix + "job-select"} name="job" value={job} onChange={e=>setJob(e.target.value)} disabled={busy}><option value="">Rank all saved jobs</option>{workspace?.jobs.map(j=><option key={j.id} value={j.id}>{j.title} · {j.company}</option>)}</select></>}
        {workspace?.jobs.length === 0 && <div className="inline-hint"><Icon name="alert" size={17}/> <span><a href="#jobs">Add a job description</a> to start your first analysis.</span></div>}
        <Button type="submit" className="wide-btn" icon={ranked?'compare':'scan'} disabled={!workspace||busy||uploading||text.length>100000&&!selected} formNoValidate={workspace?.jobs.length===0}>{busy ? 'Analyzing…' : ranked ? 'Compare all jobs' : 'Analyze resume'}</Button><Notice notice={notice}/>
      </form></Card><Results data={data} request={request} ranked={ranked} resultRef={resultRef}/></div></>;
}

function Search({ value, setValue, placeholder }) {
  return <div className="search-field"><Icon name="search" size={18}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e=>setValue(e.target.value)}/>{value && <button type="button" className="icon-btn" aria-label="Clear search" onClick={()=>setValue('')}><Icon name="close" size={15}/></button>}</div>;
}
function SavedResumes({ workspace, onReuse, onNew }) {
  const [query,setQuery] = useState('');
  const all = workspace?.resumes ?? [];
  const rows = all.filter(item => (item.name + ' ' + item.id).toLowerCase().includes(query.toLowerCase()));
  return <><PageHeading eyebrow="YOUR DOCUMENT LIBRARY" title="Saved resumes" action={<Button icon="plus" onClick={onNew}>Add a resume</Button>}>Manage your saved resume references and reuse them for future analyses.</PageHeading>
    <Card title="Resume library" icon="document" subtitle={all.length + ' saved ' + (all.length === 1 ? 'resume' : 'resumes')} action={<Search value={query} setValue={setQuery} placeholder="Search resumes…"/>}>
      {!workspace ? <Skeleton/> : rows.length ? <div className="resume-grid">{rows.map(resume=><article className="resume-card" key={resume.id}><div className="resume-card-top"><span className="file-icon"><Icon name="document" size={27}/></span><span className="pill success"><Icon name="check" size={13}/> Saved</span></div><h3>{resume.name}</h3><p>Resume #{resume.id}</p><Button variant="secondary" icon="scan" onClick={()=>onReuse(resume.id)}>Analyze resume</Button></article>)}</div> : <Empty icon="document" title={all.length ? 'No matching resumes' : 'No saved resumes yet'} action={all.length ? <Button variant="secondary" onClick={()=>setQuery('')}>Clear search</Button> : <Button icon="plus" onClick={onNew}>Add a resume</Button>}>{all.length ? 'Try a different candidate name or resume number.' : 'Analyze a resume with the save option selected to build your library.'}</Empty>}
    </Card></>;
}
function Jobs({ workspace, request, refresh, notify }) {
  const [jobEdits,setJobEdits]=useState({});
  const [jobDetails,setJobDetails]=useState({});
  const [description,setDescription]=useState('');
  const [uploading,setUploading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState(null);
  const [query,setQuery]=useState('');
  const [revision,setRevision]=useState(0);
  const all=workspace?.jobs??[];
  const jobs=all.filter(j=>(j.title+' '+j.company).toLowerCase().includes(query.toLowerCase()));
  function imported(text) {setDescription(text);setJobDetails(detectJobDetails(text));setJobEdits(({title,company})=>({title:title?.trim()?title:undefined,company:company?.trim()?company:undefined}));}
  async function submit(event) {
    event.preventDefault();if(saving||uploading||description.length>20000)return;
    const form = new URLSearchParams(new FormData(event.currentTarget));
    setSaving(true);setNotice(null);
    try {await request('/jobs',form);setJobEdits({});setJobDetails({});setDescription('');setRevision(r=>r+1);setNotice({message:'Job description saved.'});notify({message:'Job description saved.'});try{await refresh();}catch{setNotice({error:true,message:'Job saved. Refresh to update the list.'});}}
    catch(e){setNotice({error:true,message:e.message});}finally{setSaving(false);}
  }
  return <><PageHeading eyebrow="YOUR OPPORTUNITIES" title="Job descriptions" action={<LinkButton page="comparison" icon="compare">Compare jobs</LinkButton>}>Build a library of roles and requirements to compare against your resumes.</PageHeading><div className="jobs-layout">
    <Card title="Add a job description" subtitle="Enter role details or import a document" icon="plus"><form className="form-stack" onSubmit={submit}><label htmlFor="job-title">Job title</label><input id="job-title" name="title" maxLength={120} value={jobEdits.title ?? jobDetails.title ?? ''} onChange={e=>setJobEdits(prev=>({...prev,title:e.target.value}))} placeholder="e.g. Frontend Developer" required/><label htmlFor="company">Company</label><input id="company" name="company" maxLength={120} value={jobEdits.company ?? jobDetails.company ?? ''} onChange={e=>setJobEdits(prev=>({...prev,company:e.target.value}))} placeholder="Company name" required/><Upload key={revision} id="job-upload" request={request} disabled={saving} busy={uploading} setBusy={setUploading} onText={imported}/><label htmlFor="description">Job description or required skills <small>{description.length.toLocaleString()} / 20,000</small></label><textarea id="description" name="description" rows={7} maxLength={20000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Paste the job description or list the required skills." readOnly={saving||uploading} required/>{description.length>20000&&<Notice notice={{error:true,message:'Shorten the description to 20,000 characters.'}}/>}<Button icon="plus" type="submit" disabled={saving||uploading||description.length>20000} className="wide-btn">{saving?'Saving…':'Save job description'}</Button><Notice notice={notice}/></form></Card>
    <Card title="Job library" icon="briefcase" subtitle={all.length+' saved job descriptions'} action={<Search value={query} setValue={setQuery} placeholder="Search jobs…"/>}>{!workspace?<Skeleton/>:jobs.length?<div className="job-list">{jobs.map(job=><article key={job.id} className="job-row"><span className="file-icon"><Icon name="briefcase"/></span><div><h3>{job.title}</h3><p>{job.company} · Job #{job.id}</p></div><span className="pill success">Saved</span></article>)}</div>:<Empty icon="briefcase" title={all.length?'No matching jobs':'No job descriptions yet'}>{all.length?'Try a different role or company.':'Add your first job description to start comparing resumes.'}</Empty>}</Card></div></>;
}
function History({ history, notice, retry }) {
  const [query,setQuery] = useState('');
  const [filter,setFilter] = useState('all');
  const rows = (history??[]).map(parseHistory).filter(r=>(r.candidate+' '+r.title+' '+r.company).toLowerCase().includes(query.toLowerCase()) && (filter==='all'||scoreTone(r.score)===filter));
  return <><PageHeading eyebrow="YOUR CAREER JOURNEY" title="Analysis history" action={<LinkButton page="analysis" icon="scan" variant="primary">New analysis</LinkButton>}>Review your completed comparisons, match scores and skill insights.</PageHeading><Card title="All analyses" icon="history" subtitle={(history?.length??0)+' recorded comparisons'}><div className="table-controls"><Search value={query} setValue={setQuery} placeholder="Search candidate, job or company…"/><select aria-label="Filter by match score" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All match scores</option><option value="success">80–100%</option><option value="warning">50–79%</option><option value="danger">Below 50%</option><option value="neutral">N/A</option></select><Button variant="secondary" icon="history" onClick={retry}>Refresh</Button></div><Notice notice={notice}/>{!history&&!notice?.error?<Skeleton/>:rows.length?<HistoryTable rows={rows}/>:<Empty icon="history" title={history?.length?'No matching analyses':'No analyses yet'}>{history?.length?'Adjust your search or score filter.':'Run a resume analysis to start recording your results.'}</Empty>}</Card></>;
}

function Workspace({ username, request, onLogout, signingOut, notify }) {
  const [page,setPage]=useState(activePage);
  const [workspace,setWorkspace]=useState(null);
  const [history,setHistory]=useState(null);
  const [notice,setNotice]=useState(null);
  const [historyNotice,setHistoryNotice]=useState(null);
  const [selected,setSelected]=useState('');
  const [forceSave,setForceSave]=useState(false);
  const [analysis,setAnalysis]=useState(null);
  const [ranking,setRanking]=useState(null);
  async function refresh() {
    const result=await request('/workspace');setWorkspace(result);return result;
  }
  async function refreshHistory() {
    try {const result=await request('/history');setHistory(result);setHistoryNotice(null);}
    catch(e){setHistoryNotice({error:true,message:e.message});}
  }
  async function refreshAll() {
    setNotice(null);
    try {await refresh();}catch(e){setNotice({error:true,message:e.message});}
    await refreshHistory();
  }
  useEffect(()=>{void refreshAll();},[]);
  useEffect(()=>{const change=()=>{setPage(activePage());window.scrollTo(0,0);};window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
  function newResume(){setSelected('');setForceSave(true);go('analysis');}
  function reuse(id){setSelected(String(id));setForceSave(false);go('analysis');}
  return <Shell username={username} page={page} onLogout={onLogout} signingOut={signingOut}>
    {page==='overview'&&<Overview username={username} workspace={workspace} history={history} notice={notice||historyNotice} retry={refreshAll} newResume={newResume}/>}
    {page!=='overview'&&notice?.error&&<div className="global-error"><Notice notice={notice}/><Button variant="secondary" onClick={refreshAll}>Retry</Button></div>}
    <div hidden={page!=='analysis'}><Analysis request={request} workspace={workspace} selected={selected} setSelected={setSelected} forceSave={forceSave} setForceSave={setForceSave} refresh={refresh} refreshHistory={refreshHistory} data={analysis} setData={setAnalysis} notify={notify}/></div>
    {page==='resumes'&&<SavedResumes workspace={workspace} onReuse={reuse} onNew={newResume}/>}
    {page==='jobs'&&<Jobs request={request} workspace={workspace} refresh={refresh} notify={notify}/>}
    <div hidden={page!=='comparison'}><Analysis key="ranking" request={request} workspace={workspace} selected={selected} setSelected={setSelected} forceSave={false} setForceSave={setForceSave} refresh={refresh} refreshHistory={refreshHistory} ranked data={ranking} setData={setRanking} notify={notify}/></div>
    {page==='history'&&<History history={history} notice={historyNotice} retry={refreshHistory}/>}
  </Shell>;
}

export default function CareerApp({ request = apiRequest }) {
  const [username,setUsername]=useState(null);

  const [notice,setNotice]=useState(null);
  const [signingOut,setSigningOut]=useState(false);

  useEffect(()=>{const ended=()=>{setUsername('');setNotice({message:'Your session ended. Sign in to continue.'});};window.addEventListener('session-ended',ended);request('/session').then(s=>setUsername(s.username)).catch(e=>{setNotice({error:true,message:e.message});setUsername('');});return()=>window.removeEventListener('session-ended',ended);},[request]);
  useEffect(()=>{if(!notice || notice.error || !username)return;const timer=setTimeout(()=>setNotice(null),4500);return()=>clearTimeout(timer);},[notice,username]);
  async function logout(){setSigningOut(true);try{await request('/logout',new URLSearchParams());setUsername('');setNotice(null);}catch(e){setNotice({error:true,message:e.message});}finally{setSigningOut(false);}}
  function signedIn(name){setNotice(null);setUsername(name);go('overview');}
  return <div className="app">
    {username===null?<div className="checking-session"><Brand/><span className="spinner"/><p>Preparing your workspace…</p></div>:username?<><Workspace username={username} request={request} onLogout={logout} signingOut={signingOut} notify={setNotice}/>{notice&&<div className="toast"><Notice notice={notice}/><button className="icon-btn" aria-label="Dismiss notification" onClick={()=>setNotice(null)}><Icon name="close"/></button></div>}</>:<Auth request={request} onSuccess={signedIn} notice={notice} onNotice={setNotice}/>}
  </div>;
}
