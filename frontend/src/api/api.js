import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const client = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 120000, // the free server sleeps when nobody uses it, and needs about a minute to wake up
});

// Wake the server as soon as the site opens, so it is ready at sign-in.
if (import.meta.env.PROD) client.get('/').catch(() => {});

let token = null;
const signedOutListeners = new Set();

export function setToken(t) {
  token = t;
}

/** Seconds-since-1970 expiry inside a token, or 0 if it can't be read. */
export function tokenExpiry(t) {
  try {
    const body = t.split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(body + '='.repeat((4 - (body.length % 4)) % 4))).exp || 0;
  } catch {
    return 0;
  }
}

/** Called when the server says the sign-in expired. Returns an unsubscribe function. */
export function onSignedOut(fn) {
  signedOutListeners.add(fn);
  return () => signedOutListeners.delete(fn);
}

client.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (r) => r,
  (err) => {
    // Only end the session if this request was sent with the current token. A late
    // reply to a request made with an older token must not sign out a fresh sign-in.
    const sentWith = err?.config?.headers?.Authorization;
    if (err?.response?.status === 401 && token && sentWith === `Bearer ${token}`) signedOutListeners.forEach((fn) => fn());
    return Promise.reject(err);
  },
);

/** Turns any failed request into one short sentence a person can act on. */
export function errorText(err) {
  if (err?.code === 'ERR_NETWORK') return 'The server is not answering. Check that the API is running.';
  if (err?.code === 'ECONNABORTED') return 'The server took too long. Please try again.';
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return detail.map((d) => `${d.loc?.slice(-1)[0] ?? ''} ${d.msg}`.trim()).join('. ');
  return err?.message || 'Something went wrong.';
}

const get = (url, config) => client.get(url, config).then((r) => r.data);
const post = (url, body, config) => client.post(url, body, config).then((r) => r.data);
const patch = (url, body) => client.patch(url, body).then((r) => r.data);
const del = (url) => client.delete(url).then((r) => r.data);
const upload = (url, file, params) => {
  const form = new FormData();
  form.append('file', file);
  return post(url, form, { params, headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 });
};

/** Downloads a file that needs sign-in (a plain link can't send the token). */
async function download(url, filename) {
  const res = await client.get(url, { responseType: 'blob' });
  const href = URL.createObjectURL(res.data);
  const a = Object.assign(document.createElement('a'), { href, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export const api = {
  health: () => get('/'),

  // Sign-in
  login: (email, password) => post('/auth/login', { email, password }),
  me: () => get('/auth/me'),
  demoAccounts: () => get('/auth/demo-accounts'),
  users: () => get('/auth/users'),
  createUser: (data) => post('/auth/users', data),

  // People
  getEmployees: (department) => get('/employees', { params: department ? { department } : {} }),
  getEmployee: (id) => get(`/employees/${id}`),
  createEmployee: (data) => post('/employees', data),
  updateEmployee: (id, data) => client.put(`/employees/${id}`, data).then((r) => r.data),
  deleteEmployee: (id) => del(`/employees/${id}`),
  exportCsv: () => download('/employees/export.csv', 'nirnaya-risk-list.csv'),
  importTemplate: () => download('/employees/import-template.csv', 'nirnaya-import-template.csv'),
  importCsv: (file, dryRun) => upload('/employees/import', file, { dry_run: dryRun }),
  history: (id) => get(`/employees/${id}/history`),
  timeline: (id) => get(`/employees/${id}/timeline`),

  // Risk model
  getRisk: (id) => get(`/risk/${id}`),
  simulate: (facts) => post('/risk/simulate', facts),
  getPlan: (id) => post(`/risk/${id}/mitigation`, {}).then((r) => r.plan),
  getModelCard: () => get('/risk/model-card'),

  // Acting on risk
  actions: (id) => get(`/employees/${id}/actions`),
  allActions: (status) => get('/actions', { params: status ? { status } : {} }),
  trackStep: (id, actionId) => post(`/employees/${id}/actions`, { action_id: actionId }),
  addAction: (id, data) => post(`/employees/${id}/actions`, data),
  updateAction: (actionId, data) => patch(`/actions/${actionId}`, data),
  checkins: (id) => get(`/employees/${id}/checkins`),
  addCheckin: (id, data) => post(`/employees/${id}/checkins`, data),

  // Pulse survey
  submitPulse: (answers) => post('/pulse', answers),
  myPulse: () => get('/pulse/me'),
  pulseSummary: (days = 90) => get('/pulse/summary', { params: { days } }),

  // Exits
  exitReasons: () => get('/exits/reasons'),
  recordExit: (id, data) => post(`/employees/${id}/exit`, data),
  undoExit: (exitId) => del(`/exits/${exitId}`),
  exits: () => get('/exits'),

  // Audit log
  audit: (limit = 200) => get('/audit', { params: { limit } }),

  // Teams
  getOverview: () => get('/teams'),
  getTeam: (department) => get(`/teams/${encodeURIComponent(department)}/risk-summary`),
  companyHistory: (days = 180, department) => get('/teams/history', { params: { days, ...(department ? { department } : {}) } }),
  teamWhatIf: (body) => post('/teams/simulate', body),

  // Policy helper
  askPolicy: (question) => post('/policy/ask', { question }),
  policyFeedback: (data) => post('/policy/feedback', data),
  policyGaps: () => get('/policy/feedback'),
  policyDocuments: () => get('/policy/documents'),
  uploadPolicy: (file) => upload('/policy/documents', file),
  deletePolicy: (id) => del(`/policy/documents/${id}`),
  policyStatus: () => get('/policy/status'),

  // Onboarding
  chat: (message, profile) => post('/onboarding/chat', { user_message: message, current_profile: profile }),
  parseResumeText: (text, profile) => post('/onboarding/parse-resume-text', { resume_text: text, current_profile: profile }),
  uploadResume: (file) => upload('/onboarding/upload-resume', file),
  analyzeProfile: (profile) => post('/onboarding/analyze', { profile }),
  startOnboarding: (id, startDate) => post(`/onboarding/${id}/start`, startDate ? { start_date: startDate } : {}),
  checklist: (id) => get(`/onboarding/${id}/checklist`),
  myChecklist: () => get('/onboarding/me/checklist'),
  tickTask: (taskId, done) => patch(`/onboarding/tasks/${taskId}`, { done }),
  joiners: () => get('/onboarding/joiners'),

  // Internal moves
  openRoles: () => get('/mobility/roles'),
  addRole: (data) => post('/mobility/roles', data),
  setRoleStatus: (id, status) => client.patch(`/mobility/roles/${id}`, null, { params: { status } }).then((r) => r.data),
  matches: (id) => get(`/mobility/matches/${id}`),
  candidates: (roleId) => get(`/mobility/candidates/${roleId}`),
};

/** The 13 facts the model reads, in the order forms show them. */
export const FACTS = [
  { key: 'tenure_months', label: 'Time in the company', unit: 'months', min: 0, max: 240, step: 1, group: 'Career' },
  { key: 'total_working_years', label: 'Total work experience', unit: 'years', min: 0, max: 40, step: 1, group: 'Career' },
  { key: 'num_companies_worked', label: 'Past employers', unit: '', min: 0, max: 10, step: 1, group: 'Career' },
  { key: 'JobLevel', label: 'Job level', unit: 'of 5', min: 1, max: 5, step: 1, group: 'Career' },
  { key: 'time_since_promotion_months', label: 'Time since last promotion', unit: 'months', min: 0, max: 180, step: 1, group: 'Career' },
  { key: 'pay_ratio', label: 'Pay vs. same level', unit: 'x', min: 0.5, max: 1.6, step: 0.01, group: 'Pay' },
  { key: 'stock_option_level', label: 'Stock options', unit: 'of 3', min: 0, max: 3, step: 1, group: 'Pay' },
  { key: 'overtime_hours', label: 'Overtime', unit: 'h / week', min: 0, max: 40, step: 1, group: 'Workload' },
  { key: 'business_travel', label: 'Business travel', unit: '', min: 0, max: 2, step: 1, group: 'Workload', options: ['None', 'Some', 'Frequent'] },
  { key: 'WorkLifeBalance', label: 'Work-life balance', unit: 'of 4', min: 1, max: 4, step: 1, group: 'Feelings' },
  { key: 'engagement_score', label: 'Engagement', unit: 'of 4', min: 1, max: 4, step: 0.1, group: 'Feelings' },
  { key: 'environment_satisfaction', label: 'Work environment', unit: 'of 4', min: 1, max: 4, step: 1, group: 'Feelings' },
  { key: 'job_involvement', label: 'Job involvement', unit: 'of 4', min: 1, max: 4, step: 1, group: 'Feelings' },
];

/** Typical values from the training data, used when a fact is empty. */
export const TYPICAL = {
  pay_ratio: 1, stock_option_level: 1, environment_satisfaction: 3, job_involvement: 3,
  business_travel: 1, num_companies_worked: 2, total_working_years: 10,
};

export function factsOf(employee) {
  const out = {};
  for (const f of FACTS) {
    const v = employee?.[f.key];
    out[f.key] = v === null || v === undefined || v === '' ? TYPICAL[f.key] ?? f.min : Number(v);
  }
  return out;
}

export const BAND = {
  High: { text: 'High', color: '#C62828', bg: 'bg-coral', ring: 'border-coral', textClass: 'text-coral', pill: 'bg-coral-soft text-coral border-coral/25' },
  Medium: { text: 'Medium', color: '#B26A00', bg: 'bg-amber', ring: 'border-amber', textClass: 'text-amber', pill: 'bg-amber-soft text-amber border-amber/25' },
  Low: { text: 'Low', color: '#2E7D32', bg: 'bg-mint', ring: 'border-mint', textClass: 'text-mint', pill: 'bg-mint-soft text-mint border-mint/25' },
};

export const pct = (x) => `${Math.round((x || 0) * 100)}%`;
