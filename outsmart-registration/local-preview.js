/**
 * Local Preview Server for OUTSMART — Quiz by NEXT IAS
 * Zero-dependency Node.js server that renders Index.html/Styles.html/Scripts.html
 * and simulates Code.gs (including 3-member gate, global email uniqueness,
 * debounced slug check, ?join=<slug> invite mode, and Zoho webhook logging).
 *
 * Usage: node local-preview.js
 * Default URL: http://localhost:3456
 */

'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SMS_API_URL = process.env.SMS_API_URL || 'https://msg.mobizotech.com/V2/http-api-post.php';
const SMS_API_KEY = process.env.SMS_API_KEY || '';
const SMS_SENDER_ID = process.env.SMS_SENDER_ID || ''; // Set your 6-char approved Sender ID (e.g. 'NXTIAS')
const SMS_PE_ID = process.env.SMS_PE_ID || '';
const SMS_TEMPLATE_ID = process.env.SMS_TEMPLATE_ID || '';
const SMS_OTP_TEMPLATE = process.env.SMS_OTP_TEMPLATE || 'Your OTP for OUTSMART - Quiz by NEXT IAS is {OTP}. Valid for 10 minutes.';
const OTP_DEMO_MODE = process.env.OTP_DEMO_MODE !== 'false';

const PORT = Number(process.env.PORT) || 3456;
const DIR = __dirname;
const DB_PATH = path.join(DIR, 'local-db.json');

const PROGRAM_NAME = 'OUT Smart — Quiz by NEXT IAS';
const PROGRAM_TAGLINE = 'Where Raw Talent Meets Its True Potential.';
const PHASE_1_DATETIME_ISO = '2027-01-31T11:30:00+05:30';
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || 'OUTSMART-ADMIN-2027';
const PHASE_2_GROUPS = ['A', 'B', 'C', 'D', 'E'];
const MAX_PHASE_2_TEAMS = 25;
const MAX_TEAMS_PER_GROUP = 5;
const COMPETITION_STAGES = [
  'Registered',
  'Shortlisted for Phase II',
  'Assigned Group A-E',
  'Finalist',
  'Winner'
];
const NEXTIAS_REFERENCE_URL = 'https://www.nextias.com/lp/anubhav-prelims';
const NEXTIAS_LOGO_URL = 'https://cdnstatic.nextias.com/cdn-cgi/image/format=auto/assets/images/logo/next-ias.png';
const MAX_TEAM_SIZE = 3;

const ALLOWED_STREAMS = [
  'Arts / Humanities',
  'Science',
  'Commerce',
  'Engineering / B.Tech',
  'Law',
  'Management',
  'Medical',
  'Other'
];

const ALLOWED_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  'Final Year'
];

const COMMON_COURSES = [
  'B.A. (Hons)',
  'B.A. Programme',
  'B.Com (Hons)',
  'B.Com',
  'B.Sc. (Hons)',
  'B.Sc.',
  'B.Tech',
  'B.E.',
  'BBA',
  'BMS',
  'BCA',
  'B.A. LL.B. (Hons)',
  'BBA LL.B.',
  'LL.B.',
  'MBBS',
  'BDS',
  'B.Pharm',
  'B.Arch',
  'B.Des',
  'B.Ed',
  'B.Stat / B.Math',
  'B.M.M. / B.J.M.C.',
  'B.Voc',
  'Integrated M.A. / M.Sc.',
  'Other UG Course'
];

const SLUG_REGEX = /^[a-z0-9_-]{3,40}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^\d{10}$/;

const STARTER_COLLEGES = [
  { name: "St. Stephen's College, University of Delhi", city: 'New Delhi' },
  { name: 'Hindu College, University of Delhi', city: 'New Delhi' },
  { name: 'Shri Ram College of Commerce (SRCC)', city: 'New Delhi' },
  { name: 'Miranda House, University of Delhi', city: 'New Delhi' },
  { name: 'Hansraj College, University of Delhi', city: 'New Delhi' },
  { name: 'Kirori Mal College, University of Delhi', city: 'New Delhi' },
  { name: 'Lady Shri Ram College for Women (LSR)', city: 'New Delhi' },
  { name: 'Ramjas College, University of Delhi', city: 'New Delhi' },
  { name: 'Sri Venkateswara College, University of Delhi', city: 'New Delhi' },
  { name: 'Delhi Technological University (DTU)', city: 'New Delhi' },
  { name: 'Netaji Subhas University of Technology (NSUT)', city: 'New Delhi' },
  { name: 'Indian Institute of Technology Delhi (IIT Delhi)', city: 'New Delhi' },
  { name: 'Jawaharlal Nehru University (JNU)', city: 'New Delhi' },
  { name: 'Jamia Millia Islamia', city: 'New Delhi' },
  { name: 'National Law University Delhi (NLUD)', city: 'New Delhi' },
  { name: 'University of Allahabad', city: 'Prayagraj' },
  { name: 'Motilal Nehru National Institute of Technology (MNNIT)', city: 'Prayagraj' },
  { name: 'Banaras Hindu University (BHU)', city: 'Varanasi' },
  { name: 'Indian Institute of Technology (BHU) Varanasi', city: 'Varanasi' },
  { name: 'University of Lucknow', city: 'Lucknow' },
  { name: 'University of Rajasthan', city: 'Jaipur' },
  { name: 'Malaviya National Institute of Technology (MNIT)', city: 'Jaipur' },
  { name: 'Presidency University', city: 'Kolkata' },
  { name: 'Jadavpur University', city: 'Kolkata' },
  { name: "St. Xavier's College, Kolkata", city: 'Kolkata' },
  { name: 'Patna University', city: 'Patna' },
  { name: "St. Xavier's College, Mumbai", city: 'Mumbai' },
  { name: 'Indian Institute of Technology Bombay (IIT Bombay)', city: 'Mumbai' },
  { name: 'Narsee Monjee Institute of Management Studies (NMIMS)', city: 'Mumbai' },
  { name: 'Fergusson College', city: 'Pune' },
  { name: 'Symbiosis International University', city: 'Pune' },
  { name: 'Loyola College', city: 'Chennai' },
  { name: 'Madras Christian College (MCC)', city: 'Chennai' },
  { name: 'Indian Institute of Technology Madras (IIT Madras)', city: 'Chennai' },
  { name: 'Anna University', city: 'Chennai' },
  { name: 'Christ University', city: 'Bengaluru' },
  { name: "St. Joseph's University", city: 'Bengaluru' },
  { name: 'Osmania University', city: 'Hyderabad' },
  { name: 'Panjab University', city: 'Chandigarh' },
  { name: 'Gujarat University', city: 'Ahmedabad' }
];

function mergeStarterColleges(list) {
  const seen = new Set();
  const out = [];
  (Array.isArray(list) ? list : []).concat(STARTER_COLLEGES).forEach((c) => {
    const name = c && c.name ? String(c.name).trim() : '';
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ name, city: c.city ? String(c.city).trim() : '' });
  });
  return out;
}

function loadDb() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
      return {
        groups: Array.isArray(parsed.groups) ? parsed.groups : [],
        members: Array.isArray(parsed.members) ? parsed.members : [],
        colleges: mergeStarterColleges(parsed.colleges)
      };
    }
  } catch (err) {
    console.warn('Warning: could not read local-db.json, starting fresh:', err.message);
  }
  return { groups: [], members: [], colleges: STARTER_COLLEGES.slice() };
}

function saveDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

function sanitizeText(v) {
  return String(v || '').replace(/\s+/g, ' ').trim();
}

function normalizeSlug(v) {
  return String(v || '').trim().toLowerCase();
}

function normalizeEmail(v) {
  return String(v || '').trim().toLowerCase();
}

function normalizePhone(v) {
  let digits = String(v || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

function nowIstString() {
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }) + ' IST';
}

function normalizeCollege(v) {
  return String(v || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function validateMemberPayload(payload) {
  const fullName = sanitizeText(payload.fullName);
  const email = normalizeEmail(payload.email);
  const phone = normalizePhone(payload.phone);
  const college = sanitizeText(payload.college);
  const course = sanitizeText(payload.course);
  const stream = sanitizeText(payload.stream);
  const year = sanitizeText(payload.year);

  if (fullName.length < 2 || fullName.length > 100) {
    return { ok: false, field: 'fullName', error: 'Full Name must be between 2 and 100 characters.' };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, field: 'email', error: 'Please enter a valid Email ID.' };
  }
  if (!PHONE_REGEX.test(phone)) {
    return { ok: false, field: 'phone', error: 'Please enter a valid 10-digit mobile number.' };
  }
  if (college.length < 2 || college.length > 150) {
    return { ok: false, field: 'college', error: 'Please enter or select your College / University.' };
  }
  if (course.length < 2 || course.length > 100) {
    return { ok: false, field: 'course', error: 'Please select or enter your Course / Degree (e.g. B.A. (Hons), B.Tech, B.Com).' };
  }
  if (!ALLOWED_STREAMS.includes(stream)) {
    return { ok: false, field: 'stream', error: 'Please select a valid Stream from the dropdown.' };
  }
  if (!ALLOWED_YEARS.includes(year)) {
    return { ok: false, field: 'year', error: 'Please select a valid Year of study from the dropdown.' };
  }
  return { ok: true, data: { fullName, email, phone, college, course, stream, year } };
}

const localCache = new Map();

function cachePut(key, val, ttlSeconds) {
  localCache.set(key, { value: String(val), expiresAt: Date.now() + ttlSeconds * 1000 });
}

function cacheGet(key) {
  const entry = localCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    localCache.delete(key);
    return null;
  }
  return entry.value;
}

function cacheRemove(key) {
  localCache.delete(key);
}

function emailExistsGlobally(db, email) {
  return db.members.some((m) => m.slug && normalizeEmail(m.email) === email) ||
    db.groups.some((g) => normalizeEmail(g.captainEmail) === email);
}

function buildAppUrl(req) {
  const host = (req && req.headers && req.headers.host) ? req.headers.host : `localhost:${PORT}`;
  return `http://${host}`;
}

function checkSlugAvailability(rawSlug) {
  const slug = normalizeSlug(rawSlug);
  if (!slug) {
    return { valid: false, available: false, slug: '', message: 'Enter a group handle (min 3 characters).' };
  }
  if (!SLUG_REGEX.test(slug)) {
    return {
      valid: false,
      available: false,
      slug,
      message: 'Use 3–40 lowercase letters, numbers, hyphens (-), or underscores (_).'
    };
  }
  const db = loadDb();
  const exists = db.groups.some((g) => g.slug === slug);
  if (exists) {
    return { valid: true, available: false, slug, message: `Handle "@${slug}" is already taken. Choose another.` };
  }
  return { valid: true, available: true, slug, message: `Handle "@${slug}" is available!` };
}

function getGroupDetails(rawSlug, appUrl) {
  const slug = normalizeSlug(rawSlug);
  if (!slug || !SLUG_REGEX.test(slug)) {
    return { found: false, slug: String(rawSlug || '').trim().toLowerCase(), error: 'Invalid or malformed team handle.' };
  }

  const db = loadDb();
  const group = db.groups.find((g) => g.slug === slug);
  if (!group) {
    return { found: false, slug, error: `No team found with handle "@${slug}".` };
  }

  const members = db.members.filter((m) => m.slug === slug);
  const actualCount = members.length;
  const effectiveStatus = actualCount >= MAX_TEAM_SIZE ? 'READY' : 'INCOMPLETE';

  return {
    found: true,
    slug: group.slug,
    groupName: group.groupName,
    primaryCollege: group.primaryCollege,
    status: effectiveStatus,
    memberCount: actualCount,
    maxTeamSize: MAX_TEAM_SIZE,
    isLocked: actualCount >= MAX_TEAM_SIZE,
    createdAt: group.createdAt,
    completedAt: group.completedAt || '',
    competitionStage: group.competitionStage || 'Registered',
    phase2Group: group.phase2Group || '',
    phase1Score: group.phase1Score !== undefined && group.phase1Score !== '' ? group.phase1Score : '',
    inviteUrl: `${appUrl}?join=${encodeURIComponent(group.slug)}`,
    roster: members.map((m) => ({
      role: m.role,
      fullName: m.fullName,
      college: m.college,
      course: m.course || '',
      stream: m.stream,
      year: m.year,
      joinedAt: m.joinedAt
    }))
  };
}

function createGroupAndCaptain(payload, appUrl) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid registration payload.' };
  }

  const groupName = sanitizeText(payload.groupName);
  const slug = normalizeSlug(payload.groupSlug);
  const memberValidation = validateMemberPayload(payload);

  if (groupName.length < 2 || groupName.length > 80) {
    return { ok: false, field: 'groupName', error: 'Team / Group Name must be between 2 and 80 characters.' };
  }
  if (!SLUG_REGEX.test(slug)) {
    return {
      ok: false,
      field: 'groupSlug',
      error: 'Group handle must be 3–40 chars using lowercase letters, numbers, hyphens (-), or underscores (_).'
    };
  }
  if (!memberValidation.ok) return memberValidation;

  const member = memberValidation.data;
  const otpProof = verifyPhoneProof(member.phone, payload.otpToken, payload.sessionToken);
  if (!otpProof.ok) {
    return { ok: false, field: 'phone', error: otpProof.error };
  }

  const db = loadDb();

  if (db.groups.some((g) => g.slug === slug)) {
    return { ok: false, field: 'groupSlug', error: `Group handle "@${slug}" is already claimed.` };
  }
  if (emailExistsGlobally(db, member.email)) {
    return {
      ok: false,
      field: 'email',
      error: `This email ID (${member.email}) is already registered in an OUTSMART team. Each student may join only one team.`
    };
  }

  const nowStr = nowIstString();
  db.groups.push({
    slug,
    groupName,
    primaryCollege: member.college,
    status: 'INCOMPLETE',
    memberCount: 1,
    captainEmail: member.email,
    createdAt: nowStr,
    completedAt: '',
    crmSynced: 'PENDING',
    competitionStage: 'Registered',
    phase2Group: '',
    phase1Score: ''
  });

  db.members = db.members.filter((m) => normalizeEmail(m.email) !== member.email);
  db.members.push({
    slug,
    role: 'Captain',
    fullName: member.fullName,
    email: member.email,
    phone: member.phone,
    college: member.college,
    course: member.course,
    stream: member.stream,
    year: member.year,
    joinedAt: nowStr
  });

  saveDb(db);
  if (payload.otpToken) cacheRemove('REG_VERIFIED_' + String(payload.otpToken).trim());
  return {
    ok: true,
    message: 'Team created! Share your invite link with 2 more members to complete your 3-member roster.',
    group: getGroupDetails(slug, appUrl)
  };
}

function joinExistingGroup(payload, appUrl) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid join payload.' };
  }

  const slug = normalizeSlug(payload.groupSlug);
  if (!SLUG_REGEX.test(slug)) {
    return { ok: false, error: 'Invalid team handle.' };
  }

  const memberValidation = validateMemberPayload(payload);
  if (!memberValidation.ok) return memberValidation;

  const member = memberValidation.data;
  const otpProof = verifyPhoneProof(member.phone, payload.otpToken, payload.sessionToken);
  if (!otpProof.ok) {
    return { ok: false, field: 'phone', error: otpProof.error };
  }

  const db = loadDb();
  const group = db.groups.find((g) => g.slug === slug);

  if (!group) {
    return {
      ok: false,
      notFound: true,
      error: `Team "@${slug}" could not be found. It may have been removed or not yet registered.`
    };
  }

  const currentMembers = db.members.filter((m) => m.slug === slug);
  if (currentMembers.length >= MAX_TEAM_SIZE || group.status === 'READY') {
    return {
      ok: false,
      teamFull: true,
      error: 'This team already has 3/3 members and its roster is locked.',
      group: getGroupDetails(slug, appUrl)
    };
  }

  if (normalizeCollege(member.college) !== normalizeCollege(group.primaryCollege)) {
    return {
      ok: false,
      field: 'college',
      error: `Same-college eligibility rule: All 3 members must belong to "${group.primaryCollege}". Registration from a different college is not allowed.`
    };
  }

  if (emailExistsGlobally(db, member.email)) {
    return {
      ok: false,
      field: 'email',
      error: `This email ID (${member.email}) is already registered in an OUTSMART team. Each student may join only one team.`
    };
  }

  const nowStr = nowIstString();
  const newCount = currentMembers.length + 1;
  const isCompleting = newCount === MAX_TEAM_SIZE;

  const newMember = {
    slug,
    role: 'Member',
    fullName: member.fullName,
    email: member.email,
    phone: member.phone,
    college: member.college,
    course: member.course,
    stream: member.stream,
    year: member.year,
    joinedAt: nowStr
  };
  db.members = db.members.filter((m) => normalizeEmail(m.email) !== member.email);
  db.members.push(newMember);

  group.memberCount = newCount;
  group.status = isCompleting ? 'READY' : 'INCOMPLETE';
  if (isCompleting) {
    group.completedAt = nowStr;
    group.crmSynced = 'LOCAL_LOGGED';
  }

  saveDb(db);
  if (payload.otpToken) cacheRemove('REG_VERIFIED_' + String(payload.otpToken).trim());

  if (isCompleting) {
    const allMembers = currentMembers.concat([newMember]);
    console.log('\n[Zoho CRM Webhook Simulation — TEAM READY 3/3]');
    console.log(JSON.stringify({
      lead_source: 'OUTSMART Quiz',
      program: PROGRAM_NAME,
      event_type: 'TEAM_READY',
      group_slug: group.slug,
      group_name: group.groupName,
      primary_college: group.primaryCollege,
      status: 'READY',
      member_count: 3,
      captain_email: group.captainEmail,
      created_at: group.createdAt,
      completed_at: group.completedAt,
      invite_url: `${appUrl}?join=${encodeURIComponent(group.slug)}`,
      members: allMembers
    }, null, 2));
  }

  return {
    ok: true,
    teamCompleted: isCompleting,
    message: isCompleting
      ? 'Team complete (3/3)! Your roster is now confirmed and locked as READY.'
      : 'Welcome aboard! You joined as Member 2/3. One more member needed to complete the team.',
    group: getGroupDetails(slug, appUrl)
  };
}

// ==================== OTP, SIGN-IN & DASHBOARD (LOCAL MIRROR) ====================

function genOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function verifyPhoneProof(phone, otpToken, sessionToken) {
  if (otpToken) {
    const verifiedPhone = cacheGet('REG_VERIFIED_' + String(otpToken).trim());
    if (verifiedPhone && verifiedPhone === phone) return { ok: true };
  }
  if (sessionToken) {
    const sess = getSessionLocal(sessionToken);
    if (sess && sess.phone === phone) return { ok: true };
  }
  return { ok: false, error: 'Please verify your 10-digit mobile number with OTP before submitting.' };
}

function dispatchMobizotechRawLocal(phone, msgText, purpose) {
  return new Promise((resolve) => {
    const apiKey = String(SMS_API_KEY || '').trim();
    const senderId = String(SMS_SENDER_ID || '').trim();
    if (!apiKey || !senderId) {
      console.log(`[Local SMS - ${purpose}] To: +91-${phone} | Message: ${msgText}`);
      resolve({ sent: false, channel: 'demo' });
      return;
    }

    const payloadObj = {
      apikey: apiKey,
      senderid: senderId,
      number: '91' + phone,
      message: msgText,
      format: 'json'
    };
    if (String(SMS_PE_ID || '').trim()) payloadObj.pe_id = String(SMS_PE_ID).trim();
    if (String(SMS_TEMPLATE_ID || '').trim()) payloadObj.template_id = String(SMS_TEMPLATE_ID).trim();

    const postData = JSON.stringify(payloadObj);
    const targetUrl = new URL(SMS_API_URL);
    const transport = targetUrl.protocol === 'https:' ? https : http;

    const req = transport.request(
      {
        hostname: targetUrl.hostname,
        port: targetUrl.port || (targetUrl.protocol === 'https:' ? 443 : 80),
        path: targetUrl.pathname + targetUrl.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        },
        timeout: 10000
      },
      (resp) => {
        let raw = '';
        resp.on('data', (c) => { raw += c; });
        resp.on('end', () => {
          let parsed = {};
          try { parsed = JSON.parse(raw || '{}'); } catch (e) {}
          if (parsed && String(parsed.status || '').toUpperCase() === 'OK') {
            console.log(`[Mobizotech SMS Sent - ${purpose}] +91-${phone} | msgid=${parsed.msgid || ''}`);
            resolve({ sent: true, channel: 'mobizotech_sms', msgid: parsed.msgid || '' });
          } else {
            const errMsg = (parsed && parsed.status ? parsed.status + ': ' : '') +
              ((parsed && parsed.message) || `HTTP ${resp.statusCode}`);
            console.warn(`[Mobizotech SMS Error - ${purpose}]`, raw);
            resolve({ sent: false, channel: 'mobizotech_error', errorMessage: errMsg });
          }
        });
      }
    );

    req.on('error', (err) => {
      console.warn(`[Mobizotech SMS Network Error - ${purpose}]`, err.message);
      resolve({ sent: false, channel: 'mobizotech_error', errorMessage: err.message });
    });
    req.on('timeout', () => {
      req.destroy(new Error('SMS API request timed out'));
    });

    req.write(postData);
    req.end();
  });
}

function dispatchMobizotechSmsLocal(phone, otp, purpose) {
  const msgText = String(SMS_OTP_TEMPLATE)
    .replace(/\{OTP\}/g, otp)
    .replace(/\{#var#\}/g, otp);
  return dispatchMobizotechRawLocal(phone, msgText, purpose);
}

async function sendTeammateInvite(payload, appUrl) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid invite payload.' };
  }
  const slug = normalizeSlug(payload.groupSlug);
  const fullName = sanitizeText(payload.fullName);
  const email = normalizeEmail(payload.email);
  const phone = normalizePhone(payload.phone);

  if (!SLUG_REGEX.test(slug)) return { ok: false, error: 'Invalid team handle.' };
  if (fullName.length < 2 || fullName.length > 100) {
    return { ok: false, field: 'inv-fullName', error: 'Enter teammate Full Name (at least 2 characters).' };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, field: 'inv-email', error: 'Enter a valid teammate Email ID.' };
  }
  if (!PHONE_REGEX.test(phone)) {
    return { ok: false, field: 'inv-phone', error: 'Enter a valid 10-digit teammate mobile number.' };
  }

  const db = loadDb();
  const group = db.groups.find((g) => g.slug === slug);
  if (!group) return { ok: false, error: `Team "@${slug}" not found.` };
  const members = db.members.filter((m) => m.slug === slug);
  if (members.length >= MAX_TEAM_SIZE || group.status === 'READY') {
    return { ok: false, error: 'This team already has 3/3 members and is locked.' };
  }
  if (emailExistsGlobally(db, email)) {
    return { ok: false, field: 'inv-email', error: `This email (${email}) is already registered in an OUT Smart team.` };
  }

  const baseUrl = `${appUrl}?join=${encodeURIComponent(slug)}`;
  const personalUrl = `${baseUrl}&pname=${encodeURIComponent(fullName)}&pemail=${encodeURIComponent(email)}&pphone=${encodeURIComponent(phone)}`;
  const smsMsg = `Hi ${fullName}, join team "${group.groupName}" (${group.primaryCollege}) for ${PROGRAM_NAME}. Verify OTP & join: ${personalUrl}`;
  const smsRes = await dispatchMobizotechRawLocal(phone, smsMsg, 'TEAMMATE_INVITE');

  console.log(`\n[Local Email Invite] To: ${email} | Subject: Join "${group.groupName}" (${PROGRAM_NAME}) | Link: ${personalUrl}\n`);

  const waText = `Hi ${fullName}! Join my ${PROGRAM_NAME} quiz team "${group.groupName}" (${group.primaryCollege}). Click to verify your mobile OTP & join: ${personalUrl}`;
  const waHref = `https://wa.me/91${phone}?text=${encodeURIComponent(waText)}`;

  return {
    ok: true,
    personalInviteUrl: personalUrl,
    waHref,
    smsSent: smsRes.sent,
    smsStatus: smsRes.sent ? 'SMS Sent' : (smsRes.errorMessage ? `SMS: ${smsRes.errorMessage}` : 'SMS Logged (Local Demo)'),
    emailSent: true,
    emailStatus: 'Email Logged (Local Preview)',
    message: `Invite ready & dispatched for ${fullName} (${email} / +91-${phone}).`
  };
}

async function sendRegistrationOtp(rawPhone) {
  const phone = normalizePhone(rawPhone);
  if (!PHONE_REGEX.test(phone)) {
    return { ok: false, error: 'Enter a valid 10-digit mobile number before requesting OTP.' };
  }
  const otp = genOtp();
  cachePut('REG_OTP_' + phone, JSON.stringify({ otp, attempts: 0 }), 600);
  const delivery = await dispatchMobizotechSmsLocal(phone, otp, 'REGISTRATION');
  if (!delivery.sent && delivery.errorMessage && !OTP_DEMO_MODE) {
    return { ok: false, error: delivery.errorMessage };
  }
  const showDemo = Boolean(OTP_DEMO_MODE && !delivery.sent);
  return {
    ok: true,
    phone,
    demoOtp: showDemo ? otp : '',
    message: delivery.sent
      ? `OTP sent via SMS to +91-${phone}.`
      : (delivery.errorMessage
          ? `SMS notice (${delivery.errorMessage}) — Demo OTP: ${otp}`
          : `OTP sent to +91-${phone} (Demo OTP: ${otp})`)
  };
}

function verifyRegistrationOtp(rawPhone, rawOtp) {
  const phone = normalizePhone(rawPhone);
  const otp = String(rawOtp || '').replace(/\D/g, '').trim();
  if (!PHONE_REGEX.test(phone)) return { ok: false, error: 'Invalid 10-digit mobile number.' };
  if (!/^\d{6}$/.test(otp)) return { ok: false, error: 'Enter the 6-digit OTP.' };

  const raw = cacheGet('REG_OTP_' + phone);
  if (!raw) return { ok: false, error: 'OTP expired or not requested. Click Send OTP again.' };

  const record = JSON.parse(raw);
  if (record.attempts >= 5) {
    cacheRemove('REG_OTP_' + phone);
    return { ok: false, error: 'Too many invalid attempts. Please request a new OTP.' };
  }
  if (record.otp !== otp) {
    record.attempts += 1;
    cachePut('REG_OTP_' + phone, JSON.stringify(record), 600);
    return { ok: false, error: 'Incorrect OTP. Please try again.' };
  }

  cacheRemove('REG_OTP_' + phone);
  const otpToken = crypto.randomUUID();
  cachePut('REG_VERIFIED_' + otpToken, phone, 1800);
  return { ok: true, phone, otpToken, message: `Mobile number +91-${phone} verified!` };
}

function findMemberByIdentifierLocal(db, rawIdentifier) {
  const val = String(rawIdentifier || '').trim();
  if (!val) return null;
  if (val.includes('@')) {
    const e = normalizeEmail(val);
    return db.members.find((m) => normalizeEmail(m.email) === e) || null;
  }
  const p = normalizePhone(val);
  if (!PHONE_REGEX.test(p)) return null;
  return db.members.find((m) => normalizePhone(m.phone) === p) || null;
}

async function sendLoginOtp(rawIdentifier) {
  const db = loadDb();
  const member = findMemberByIdentifierLocal(db, rawIdentifier);
  if (!member) {
    return { ok: false, error: 'No registered student found with that Email ID or 10-digit Mobile Number.' };
  }
  const otp = genOtp();
  cachePut('LOGIN_OTP_' + member.email, JSON.stringify({ otp, email: member.email, phone: member.phone, attempts: 0 }), 600);
  const delivery = await dispatchMobizotechSmsLocal(member.phone, otp, 'SIGN IN');
  if (!delivery.sent && delivery.errorMessage && !OTP_DEMO_MODE) {
    return { ok: false, error: delivery.errorMessage };
  }
  const showDemo = Boolean(OTP_DEMO_MODE && !delivery.sent);
  return {
    ok: true,
    maskedPhone: '******' + String(member.phone).slice(-4),
    demoOtp: showDemo ? otp : '',
    message: delivery.sent
      ? `Login OTP sent via SMS to ******${String(member.phone).slice(-4)}.`
      : (delivery.errorMessage
          ? `SMS notice (${delivery.errorMessage}) — Demo OTP: ${otp}`
          : `Login OTP sent to ******${String(member.phone).slice(-4)} (Demo OTP: ${otp})`)
  };
}

function verifyLoginOtp(rawIdentifier, rawOtp, appUrl) {
  const otp = String(rawOtp || '').replace(/\D/g, '').trim();
  if (!/^\d{6}$/.test(otp)) return { ok: false, error: 'Enter the 6-digit login OTP.' };

  const db = loadDb();
  const member = findMemberByIdentifierLocal(db, rawIdentifier);
  if (!member) return { ok: false, error: 'Student account not found.' };

  const raw = cacheGet('LOGIN_OTP_' + member.email);
  if (!raw) return { ok: false, error: 'Login OTP expired or not requested. Request a new OTP.' };

  const record = JSON.parse(raw);
  if (record.attempts >= 5) {
    cacheRemove('LOGIN_OTP_' + member.email);
    return { ok: false, error: 'Too many invalid attempts. Request a new login OTP.' };
  }
  if (record.otp !== otp) {
    record.attempts += 1;
    cachePut('LOGIN_OTP_' + member.email, JSON.stringify(record), 600);
    return { ok: false, error: 'Incorrect OTP. Please try again.' };
  }

  cacheRemove('LOGIN_OTP_' + member.email);
  const sessionToken = crypto.randomUUID();
  cachePut('SESSION_' + sessionToken, JSON.stringify({ email: member.email, phone: member.phone }), 7200);
  return { ok: true, sessionToken, dashboard: buildDashboardLocal(member.email, appUrl) };
}

function signOutSession(sessionToken) {
  if (sessionToken) cacheRemove('SESSION_' + String(sessionToken).trim());
  return { ok: true };
}

function getSessionLocal(sessionToken) {
  if (!sessionToken) return null;
  const raw = cacheGet('SESSION_' + String(sessionToken).trim());
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function buildDashboardLocal(email, appUrl) {
  const db = loadDb();
  const me = db.members.find((m) => normalizeEmail(m.email) === normalizeEmail(email));
  if (!me) return null;

  const team = me.slug ? getGroupDetails(me.slug, appUrl) : null;
  const validTeam = team && team.found ? team : null;
  const teammates = me.slug
    ? db.members.filter((m) => m.slug === me.slug).map((m) => ({
        role: m.role,
        fullName: m.fullName,
        email: m.email,
        college: m.college,
        course: m.course || '',
        stream: m.stream,
        year: m.year,
        isMe: normalizeEmail(m.email) === normalizeEmail(me.email)
      }))
    : [];

  return {
    student: {
      fullName: me.fullName,
      email: me.email,
      phone: me.phone,
      college: me.college,
      course: me.course || '',
      stream: me.stream,
      year: me.year,
      role: me.role || 'Unassigned',
      slug: me.slug || ''
    },
    team: validTeam,
    teammates
  };
}

function getStudentDashboard(sessionToken, appUrl) {
  const sess = getSessionLocal(sessionToken);
  if (!sess) return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  const data = buildDashboardLocal(sess.email, appUrl);
  if (!data) return { ok: false, authError: true, error: 'Student record not found.' };
  return { ok: true, dashboard: data };
}

function searchTeamsByHandle(sessionToken, rawQuery) {
  const sess = getSessionLocal(sessionToken);
  if (!sess) return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };

  const db = loadDb();
  const me = db.members.find((m) => normalizeEmail(m.email) === normalizeEmail(sess.email));
  const mySlug = me ? me.slug : '';
  const q = normalizeSlug(rawQuery);

  const results = db.groups
    .filter((g) => !q || g.slug.includes(q) || g.groupName.toLowerCase().includes(q))
    .map((g) => {
      const count = db.members.filter((m) => m.slug === g.slug).length;
      return {
        slug: g.slug,
        groupName: g.groupName,
        primaryCollege: g.primaryCollege,
        status: count >= MAX_TEAM_SIZE ? 'READY' : 'INCOMPLETE',
        memberCount: count,
        maxTeamSize: MAX_TEAM_SIZE,
        isFull: count >= MAX_TEAM_SIZE,
        isMyTeam: g.slug === mySlug,
        captainEmail: g.captainEmail
      };
    });

  results.sort((a, b) => {
    if (q) {
      if (a.slug === q && b.slug !== q) return -1;
      if (b.slug === q && a.slug !== q) return 1;
    }
    if (a.isFull !== b.isFull) return a.isFull ? 1 : -1;
    return a.slug.localeCompare(b.slug);
  });

  return { ok: true, teams: results.slice(0, 20) };
}

function updateTeamName(sessionToken, rawGroupName, appUrl) {
  const sess = getSessionLocal(sessionToken);
  if (!sess) return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  const newName = sanitizeText(rawGroupName);
  if (newName.length < 2 || newName.length > 80) {
    return { ok: false, error: 'Team Name must be between 2 and 80 characters.' };
  }

  const db = loadDb();
  const me = db.members.find((m) => normalizeEmail(m.email) === normalizeEmail(sess.email));
  if (!me || !me.slug) return { ok: false, error: 'You are not currently in any team.' };
  if (me.role !== 'Captain') return { ok: false, error: 'Only the Team Captain can edit the team name.' };

  const group = db.groups.find((g) => g.slug === me.slug);
  if (!group) return { ok: false, error: 'Team record not found.' };
  group.groupName = newName;
  saveDb(db);
  return { ok: true, message: `Team name updated to "${newName}".`, dashboard: buildDashboardLocal(sess.email, appUrl) };
}

function transferCaptaincy(sessionToken, rawTargetEmail, appUrl) {
  const sess = getSessionLocal(sessionToken);
  if (!sess) return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  const targetEmail = normalizeEmail(rawTargetEmail);
  if (!EMAIL_REGEX.test(targetEmail)) return { ok: false, error: 'Select a valid teammate.' };
  if (targetEmail === normalizeEmail(sess.email)) return { ok: false, error: 'You are already the Captain.' };

  const db = loadDb();
  const me = db.members.find((m) => normalizeEmail(m.email) === normalizeEmail(sess.email));
  if (!me || !me.slug) return { ok: false, error: 'You are not currently in any team.' };
  if (me.role !== 'Captain') return { ok: false, error: 'Only the current Captain can change or transfer captaincy.' };

  const target = db.members.find((m) => normalizeEmail(m.email) === targetEmail && m.slug === me.slug);
  if (!target) return { ok: false, error: 'Selected student is not in your team.' };

  const group = db.groups.find((g) => g.slug === me.slug);
  me.role = 'Member';
  target.role = 'Captain';
  if (group) group.captainEmail = target.email;
  saveDb(db);
  return { ok: true, message: 'Captaincy transferred successfully!', dashboard: buildDashboardLocal(sess.email, appUrl) };
}

function reconcileGroupLocal(db, oldSlug, wasCaptain) {
  if (!oldSlug) return;
  const remaining = db.members.filter((m) => m.slug === oldSlug);
  if (remaining.length === 0) {
    db.groups = db.groups.filter((g) => g.slug !== oldSlug);
    return;
  }
  const oldGroup = db.groups.find((g) => g.slug === oldSlug);
  if (oldGroup) {
    oldGroup.status = 'INCOMPLETE';
    oldGroup.memberCount = remaining.length;
    oldGroup.completedAt = '';
    if (wasCaptain) {
      remaining[0].role = 'Captain';
      oldGroup.captainEmail = remaining[0].email;
    }
  }
}

function switchStudentTeam(sessionToken, rawTargetSlug, appUrl) {
  const sess = getSessionLocal(sessionToken);
  if (!sess) return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  const targetSlug = normalizeSlug(rawTargetSlug);
  if (!SLUG_REGEX.test(targetSlug)) return { ok: false, error: 'Enter a valid team handle.' };

  const db = loadDb();
  const targetGroup = db.groups.find((g) => g.slug === targetSlug);
  if (!targetGroup) return { ok: false, error: `Team "@${targetSlug}" was not found.` };

  const targetMembers = db.members.filter((m) => m.slug === targetSlug);
  if (targetMembers.length >= MAX_TEAM_SIZE || targetGroup.status === 'READY') {
    return { ok: false, error: `Team "@${targetSlug}" already has 3/3 members and is locked.` };
  }

  const me = db.members.find((m) => normalizeEmail(m.email) === normalizeEmail(sess.email));
  if (!me) return { ok: false, error: 'Student profile not found.' };
  if (me.slug === targetSlug) return { ok: false, error: `You are already in "@${targetSlug}".` };
  if (normalizeCollege(me.college) !== normalizeCollege(targetGroup.primaryCollege)) {
    return {
      ok: false,
      error: `Same-college rule: You belong to "${me.college}", so you cannot join a team from "${targetGroup.primaryCollege}".`
    };
  }

  const oldSlug = me.slug;
  const wasCaptain = me.role === 'Captain';
  const nowStr = nowIstString();
  me.slug = targetSlug;
  me.role = 'Member';
  me.joinedAt = nowStr;

  if (oldSlug) reconcileGroupLocal(db, oldSlug, wasCaptain);

  const newCount = db.members.filter((m) => m.slug === targetSlug).length;
  const isCompleting = newCount === MAX_TEAM_SIZE;
  targetGroup.memberCount = newCount;
  targetGroup.status = isCompleting ? 'READY' : 'INCOMPLETE';
  if (isCompleting) {
    targetGroup.completedAt = nowStr;
    targetGroup.crmSynced = 'LOCAL_LOGGED';
  }
  saveDb(db);

  return {
    ok: true,
    message: isCompleting ? `Switched to "@${targetSlug}"! Team is now READY (3/3).` : `Switched to "@${targetSlug}" successfully!`,
    dashboard: buildDashboardLocal(sess.email, appUrl)
  };
}

function leaveCurrentTeam(sessionToken, appUrl) {
  const sess = getSessionLocal(sessionToken);
  if (!sess) return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };

  const db = loadDb();
  const me = db.members.find((m) => normalizeEmail(m.email) === normalizeEmail(sess.email));
  if (!me || !me.slug) return { ok: false, error: 'You are not currently in any team.' };

  const oldSlug = me.slug;
  const wasCaptain = me.role === 'Captain';
  me.slug = '';
  me.role = 'Unassigned';
  reconcileGroupLocal(db, oldSlug, wasCaptain);
  saveDb(db);
  return {
    ok: true,
    message: 'You have left your previous team. Search by handle to join another team or create a new one.',
    dashboard: buildDashboardLocal(sess.email, appUrl)
  };
}

function registerFullTeam(payload, appUrl) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid team registration payload.' };
  }

  const groupName = sanitizeText(payload.groupName);
  const slug = normalizeSlug(payload.groupSlug);
  const collegeName = sanitizeText(payload.collegeName);
  const ugConfirmed = Boolean(payload.ugConfirmed);

  if (groupName.length < 2 || groupName.length > 80) {
    return { ok: false, field: 'groupName', error: 'Team Name must be between 2 and 80 characters.' };
  }
  if (!SLUG_REGEX.test(slug)) {
    return { ok: false, field: 'groupSlug', error: 'Team Handle must be 3–40 lowercase letters, numbers, hyphens (-), or underscores (_).' };
  }
  if (collegeName.length < 2 || collegeName.length > 150) {
    return { ok: false, field: 'collegeName', error: 'Please enter or select your College Name.' };
  }
  if (!ugConfirmed) {
    return { ok: false, field: 'ugConfirmed', error: 'Confirm that all 3 team members are currently enrolled undergraduate (UG) students from the same college.' };
  }

  const cap = payload.captain || {};
  const m2 = payload.member2 || {};
  const m3 = payload.member3 || {};

  const capName = sanitizeText(cap.fullName);
  const capEmail = normalizeEmail(cap.email);
  const capPhone = normalizePhone(cap.phone);
  const capCourseYear = sanitizeText(cap.courseYear);

  const m2Name = sanitizeText(m2.fullName);
  const m2Email = normalizeEmail(m2.email);
  const m2Phone = normalizePhone(m2.phone);

  const m3Name = sanitizeText(m3.fullName);
  const m3Email = normalizeEmail(m3.email);
  const m3Phone = normalizePhone(m3.phone);

  if (capName.length < 2) return { ok: false, field: 'cap-fullName', error: 'Captain Full Name is required.' };
  if (!EMAIL_REGEX.test(capEmail)) return { ok: false, field: 'cap-email', error: 'Enter a valid Captain Email ID.' };
  if (!PHONE_REGEX.test(capPhone)) return { ok: false, field: 'cap-phone', error: 'Enter a valid 10-digit Captain Mobile Number.' };
  if (capCourseYear.length < 2) return { ok: false, field: 'cap-courseYear', error: 'Enter Captain Course / Year (e.g. B.A. / 2nd Year).' };

  if (m2Name.length < 2) return { ok: false, field: 'm2-fullName', error: 'Member 2 Full Name is required.' };
  if (!EMAIL_REGEX.test(m2Email)) return { ok: false, field: 'm2-email', error: 'Enter a valid Member 2 Email ID.' };
  if (!PHONE_REGEX.test(m2Phone)) return { ok: false, field: 'm2-phone', error: 'Enter a valid 10-digit Member 2 Mobile Number.' };

  if (m3Name.length < 2) return { ok: false, field: 'm3-fullName', error: 'Member 3 Full Name is required.' };
  if (!EMAIL_REGEX.test(m3Email)) return { ok: false, field: 'm3-email', error: 'Enter a valid Member 3 Email ID.' };
  if (!PHONE_REGEX.test(m3Phone)) return { ok: false, field: 'm3-phone', error: 'Enter a valid 10-digit Member 3 Mobile Number.' };

  if (capEmail === m2Email || capEmail === m3Email || m2Email === m3Email) {
    return { ok: false, field: 'm2-email', error: 'All 3 team members must have distinct Email IDs.' };
  }

  const otpProof = verifyPhoneProof(capPhone, payload.otpToken, payload.sessionToken);
  if (!otpProof.ok) {
    return { ok: false, field: 'cap-phone', error: otpProof.error };
  }

  const db = loadDb();
  if (db.groups.some((g) => g.slug === slug)) {
    return { ok: false, field: 'groupSlug', error: `Team handle "@${slug}" is already taken. Choose another.` };
  }

  const emails = [
    { email: capEmail, field: 'cap-email', label: 'Captain' },
    { email: m2Email, field: 'm2-email', label: 'Member 2' },
    { email: m3Email, field: 'm3-email', label: 'Member 3' }
  ];
  for (const e of emails) {
    if (emailExistsGlobally(db, e.email)) {
      return { ok: false, field: e.field, error: `${e.label} email (${e.email}) is already registered in another team.` };
    }
  }

  const nowStr = nowIstString();
  db.groups.push({
    slug,
    groupName,
    primaryCollege: collegeName,
    status: 'READY',
    memberCount: MAX_TEAM_SIZE,
    captainEmail: capEmail,
    createdAt: nowStr,
    completedAt: nowStr,
    crmSynced: 'LOCAL_LOGGED',
    competitionStage: 'Registered',
    phase2Group: '',
    phase1Score: ''
  });

  const trio = [
    { role: 'Captain', fullName: capName, email: capEmail, phone: capPhone, courseYear: capCourseYear },
    { role: 'Member', fullName: m2Name, email: m2Email, phone: m2Phone, courseYear: 'UG Member' },
    { role: 'Member', fullName: m3Name, email: m3Email, phone: m3Phone, courseYear: 'UG Member' }
  ];

  const trioEmails = trio.map((t) => t.email);
  db.members = db.members.filter((m) => !trioEmails.includes(normalizeEmail(m.email)));
  for (const t of trio) {
    db.members.push({
      slug,
      role: t.role,
      fullName: t.fullName,
      email: t.email,
      phone: t.phone,
      college: collegeName,
      stream: t.courseYear,
      year: 'UG',
      joinedAt: nowStr
    });
  }

  saveDb(db);
  if (payload.otpToken) cacheRemove('REG_VERIFIED_' + String(payload.otpToken).trim());

  return {
    ok: true,
    message: 'Team registered and confirmed (3/3 READY)! Captain can sign in anytime to track Phase I & II status.',
    group: getGroupDetails(slug, appUrl)
  };
}

// ==================== ADMIN DASHBOARD (LOCAL MIRROR) ====================

function verifyAdminPasscode(rawPasscode) {
  const code = String(rawPasscode || '').trim();
  if (!code || code !== ADMIN_PASSCODE) {
    return { ok: false, error: 'Invalid Admin passcode.' };
  }
  const adminToken = crypto.randomUUID();
  cachePut('ADMIN_SESSION_' + adminToken, '1', 7200);
  return { ok: true, adminToken, dashboard: buildAdminDashboardLocal() };
}

function getAdminDashboard(adminToken) {
  if (!adminToken || cacheGet('ADMIN_SESSION_' + String(adminToken).trim()) !== '1') {
    return { ok: false, authError: true, error: 'Admin session expired. Please sign in again.' };
  }
  return { ok: true, dashboard: buildAdminDashboardLocal() };
}

function adminUpdateTeamPhase(adminToken, rawSlug, updates) {
  if (!adminToken || cacheGet('ADMIN_SESSION_' + String(adminToken).trim()) !== '1') {
    return { ok: false, authError: true, error: 'Admin session expired. Please sign in again.' };
  }
  const slug = normalizeSlug(rawSlug);
  const db = loadDb();
  const group = db.groups.find((g) => g.slug === slug);
  if (!group) return { ok: false, error: 'Team not found.' };

  const stage = updates && updates.competitionStage ? String(updates.competitionStage).trim() : (group.competitionStage || 'Registered');
  let p2Group = updates && updates.phase2Group !== undefined ? String(updates.phase2Group).trim().toUpperCase() : (group.phase2Group || '');
  const score = updates && updates.phase1Score !== undefined ? updates.phase1Score : group.phase1Score;

  if (!COMPETITION_STAGES.includes(stage)) return { ok: false, error: 'Invalid competition stage.' };
  if (p2Group && !PHASE_2_GROUPS.includes(p2Group)) return { ok: false, error: 'Phase II group must be A–E.' };

  let nextStage = stage;
  if (p2Group && (nextStage === 'Registered' || nextStage === 'Shortlisted for Phase II')) {
    nextStage = 'Assigned Group A-E';
  }
  if (nextStage === 'Registered') p2Group = '';

  const shortlistedCount = db.groups.filter((g) => (g.slug === slug ? nextStage : (g.competitionStage || 'Registered')) !== 'Registered').length;
  const groupCount = p2Group
    ? db.groups.filter((g) => (g.slug === slug ? p2Group : (g.phase2Group || '')) === p2Group).length
    : 0;

  if (nextStage !== 'Registered' && shortlistedCount > MAX_PHASE_2_TEAMS) {
    return { ok: false, error: `Phase II shortlist limit reached (max ${MAX_PHASE_2_TEAMS} teams).` };
  }
  if (p2Group && groupCount > MAX_TEAMS_PER_GROUP) {
    return { ok: false, error: `Group ${p2Group} already has ${MAX_TEAMS_PER_GROUP} teams (max 5 per group).` };
  }

  group.competitionStage = nextStage;
  group.phase2Group = p2Group;
  if (score !== undefined) {
    group.phase1Score = score === '' || score === null || Number.isNaN(Number(score)) ? '' : Number(score);
  }
  saveDb(db);
  return { ok: true, message: `Updated team "@${slug}".`, dashboard: buildAdminDashboardLocal() };
}

function adminShortlistTop25AndAssign(adminToken, actionMode) {
  if (!adminToken || cacheGet('ADMIN_SESSION_' + String(adminToken).trim()) !== '1') {
    return { ok: false, authError: true, error: 'Admin session expired. Please sign in again.' };
  }
  const db = loadDb();
  if (actionMode === 'shortlist_top25') {
    const ready = db.groups
      .filter((g) => g.status === 'READY')
      .sort((a, b) => {
        const sDiff = Number(b.phase1Score || 0) - Number(a.phase1Score || 0);
        if (sDiff !== 0) return sDiff;
        return String(a.completedAt || a.createdAt).localeCompare(String(b.completedAt || b.createdAt));
      });
    ready.slice(0, MAX_PHASE_2_TEAMS).forEach((g) => {
      if (!g.competitionStage || g.competitionStage === 'Registered') {
        g.competitionStage = 'Shortlisted for Phase II';
      }
    });
  } else if (actionMode === 'assign_groups') {
    const shortlisted = db.groups
      .filter((g) => g.competitionStage && g.competitionStage !== 'Registered')
      .sort((a, b) => Number(b.phase1Score || 0) - Number(a.phase1Score || 0));
    shortlisted.slice(0, MAX_PHASE_2_TEAMS).forEach((g, idx) => {
      g.competitionStage = 'Assigned Group A-E';
      g.phase2Group = PHASE_2_GROUPS[idx % PHASE_2_GROUPS.length];
    });
  }
  saveDb(db);
  return {
    ok: true,
    message: actionMode === 'shortlist_top25'
      ? 'Shortlisted up to Top 25 READY teams for Phase II!'
      : 'Assigned shortlisted teams into Groups A–E (max 5 per group)!',
    dashboard: buildAdminDashboardLocal()
  };
}

function buildAdminDashboardLocal() {
  const db = loadDb();
  const groupCounts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  let readyTeams = 0;
  let shortlistedCount = 0;
  let finalistCount = 0;
  let totalParticipants = 0;
  const collegeSet = new Set();

  const teams = db.groups.map((g) => {
    const members = db.members.filter((m) => m.slug === g.slug);
    const stage = g.competitionStage || 'Registered';
    const p2Group = (g.phase2Group || '').toUpperCase();
    if (g.status === 'READY') readyTeams++;
    if (stage !== 'Registered') shortlistedCount++;
    if (stage === 'Finalist' || stage === 'Winner') finalistCount++;
    if (p2Group && Object.prototype.hasOwnProperty.call(groupCounts, p2Group)) groupCounts[p2Group]++;
    if (g.primaryCollege) collegeSet.add(g.primaryCollege.toLowerCase());
    totalParticipants += members.length;
    return {
      slug: g.slug,
      groupName: g.groupName,
      primaryCollege: g.primaryCollege,
      status: g.status,
      memberCount: members.length,
      captainEmail: g.captainEmail,
      createdAt: g.createdAt,
      completedAt: g.completedAt || '',
      competitionStage: stage,
      phase2Group: p2Group,
      phase1Score: g.phase1Score !== undefined && g.phase1Score !== '' ? g.phase1Score : '',
      members: members.map((m) => ({
        role: m.role,
        fullName: m.fullName,
        email: m.email,
        phone: m.phone,
        college: m.college,
        course: m.course || '',
        stream: m.stream,
        year: m.year
      }))
    };
  });

  return {
    stats: {
      totalTeams: teams.length,
      readyTeams,
      totalParticipants,
      uniqueColleges: collegeSet.size,
      shortlistedCount,
      maxShortlist: MAX_PHASE_2_TEAMS,
      finalistCount,
      groupCounts
    },
    teams
  };
}

function buildGoogleScriptShim() {
  return `
<script>
(function () {
  function createRunner(successHandler, failureHandler) {
    return new Proxy({}, {
      get: function (_target, prop) {
        if (prop === 'withSuccessHandler') {
          return function (fn) { return createRunner(fn, failureHandler); };
        }
        if (prop === 'withFailureHandler') {
          return function (fn) { return createRunner(successHandler, fn); };
        }
        return function () {
          var args = Array.prototype.slice.call(arguments);
          fetch('/api/rpc', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fn: String(prop), args: args })
          })
            .then(function (r) { return r.json(); })
            .then(function (data) {
              if (data && data.__rpcError) {
                if (typeof failureHandler === 'function') failureHandler(new Error(data.__rpcError));
              } else {
                if (typeof successHandler === 'function') successHandler(data.result);
              }
            })
            .catch(function (err) {
              if (typeof failureHandler === 'function') failureHandler(err);
            });
        };
      }
    });
  }

  window.google = window.google || {};
  window.google.script = {
    run: createRunner(null, null),
    history: {
      replace: function (_state, params) {
        var base = window.location.pathname;
        var nextUrl = base;
        if (params && params.join) {
          nextUrl = base + '?join=' + encodeURIComponent(params.join);
        } else if (params && params.view) {
          nextUrl = base + '?view=' + encodeURIComponent(params.view);
        } else if (params && params.admin) {
          nextUrl = base + '?admin=' + encodeURIComponent(params.admin);
        }
        window.history.replaceState(null, '', nextUrl);
      }
    }
  };
})();
</script>`;
}

function renderHtmlPage(req, parsedUrl) {
  const indexRaw = fs.readFileSync(path.join(DIR, 'Index.html'), 'utf8');
  const stylesRaw = fs.readFileSync(path.join(DIR, 'Styles.html'), 'utf8');
  const scriptsRaw = fs.readFileSync(path.join(DIR, 'Scripts.html'), 'utf8');

  const rawJoin = parsedUrl.searchParams.get('join') || '';
  const joinSlug = normalizeSlug(rawJoin);
  const isInviteMode = Boolean(rawJoin.trim());
  const isAdminMode = Boolean(
    parsedUrl.searchParams.get('admin') === '1' ||
    String(parsedUrl.searchParams.get('admin') || '').toLowerCase() === 'true' ||
    String(parsedUrl.searchParams.get('mode') || '').toLowerCase() === 'admin'
  );
  const isRegisterView = Boolean(
    String(parsedUrl.searchParams.get('view') || '').toLowerCase() === 'register' ||
    parsedUrl.searchParams.get('register') === '1'
  );
  const appUrl = buildAppUrl(req);
  const db = loadDb();

  let initialGroup = null;
  if (isInviteMode) {
    initialGroup = joinSlug
      ? getGroupDetails(joinSlug, appUrl)
      : { found: false, slug: rawJoin.trim().toLowerCase(), error: 'Invalid team invite handle.' };
  }

  const bootConfigJson = JSON.stringify({
    programName: PROGRAM_NAME,
    tagline: PROGRAM_TAGLINE,
    phase1DatetimeIso: PHASE_1_DATETIME_ISO,
    referenceUrl: NEXTIAS_REFERENCE_URL,
    logoUrl: NEXTIAS_LOGO_URL,
    appUrl,
    isInviteMode,
    isAdminMode,
    isRegisterView,
    joinSlug: joinSlug || rawJoin.trim().toLowerCase(),
    initialGroup,
    invitePrefill: isInviteMode ? {
      fullName: sanitizeText(parsedUrl.searchParams.get('pname') || ''),
      email: normalizeEmail(parsedUrl.searchParams.get('pemail') || ''),
      phone: normalizePhone(parsedUrl.searchParams.get('pphone') || '')
    } : null,
    colleges: db.colleges,
    commonCourses: COMMON_COURSES,
    allowedStreams: ALLOWED_STREAMS,
    allowedYears: ALLOWED_YEARS,
    phase2Groups: PHASE_2_GROUPS,
    competitionStages: COMPETITION_STAGES,
    maxTeamSize: MAX_TEAM_SIZE
  }).replace(/<\//g, '<\\/');

  return indexRaw
    .replace('<?!= include(\'Styles\'); ?>', stylesRaw)
    .replace('<?!= bootConfigJson ?>', bootConfigJson)
    .replace('<?!= include(\'Scripts\'); ?>', buildGoogleScriptShim() + '\n' + scriptsRaw);
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const appUrl = buildAppUrl(req);

  if (req.method === 'GET' && parsedUrl.pathname === '/') {
    try {
      const html = renderHtmlPage(req, parsedUrl);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(html);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Error rendering page: ' + err.message);
    }
    return;
  }

  if (req.method === 'POST' && parsedUrl.pathname === '/api/rpc') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(body || '{}');
        const fn = parsed.fn;
        const args = Array.isArray(parsed.args) ? parsed.args : [];
        let result;

        switch (fn) {
          case 'checkSlugAvailability':
            result = checkSlugAvailability(args[0]);
            break;
          case 'getGroupDetails':
            result = getGroupDetails(args[0], appUrl);
            break;
          case 'createGroupAndCaptain':
            result = createGroupAndCaptain(args[0], appUrl);
            break;
          case 'joinExistingGroup':
            result = joinExistingGroup(args[0], appUrl);
            break;
          case 'sendTeammateInvite':
            result = await sendTeammateInvite(args[0], appUrl);
            break;
          case 'getCollegesList':
            result = loadDb().colleges;
            break;
          case 'sendRegistrationOtp':
            result = await sendRegistrationOtp(args[0], args[1]);
            break;
          case 'verifyRegistrationOtp':
            result = verifyRegistrationOtp(args[0], args[1]);
            break;
          case 'sendLoginOtp':
            result = await sendLoginOtp(args[0]);
            break;
          case 'verifyLoginOtp':
            result = verifyLoginOtp(args[0], args[1], appUrl);
            break;
          case 'signOutSession':
            result = signOutSession(args[0]);
            break;
          case 'getStudentDashboard':
            result = getStudentDashboard(args[0], appUrl);
            break;
          case 'searchTeamsByHandle':
            result = searchTeamsByHandle(args[0], args[1]);
            break;
          case 'updateTeamName':
            result = updateTeamName(args[0], args[1], appUrl);
            break;
          case 'transferCaptaincy':
            result = transferCaptaincy(args[0], args[1], appUrl);
            break;
          case 'switchStudentTeam':
            result = switchStudentTeam(args[0], args[1], appUrl);
            break;
          case 'leaveCurrentTeam':
            result = leaveCurrentTeam(args[0], appUrl);
            break;
          case 'registerFullTeam':
            result = registerFullTeam(args[0], appUrl);
            break;
          case 'verifyAdminPasscode':
            result = verifyAdminPasscode(args[0]);
            break;
          case 'getAdminDashboard':
            result = getAdminDashboard(args[0]);
            break;
          case 'adminUpdateTeamPhase':
            result = adminUpdateTeamPhase(args[0], args[1], args[2]);
            break;
          case 'adminShortlistTop25AndAssign':
            result = adminShortlistTop25AndAssign(args[0], args[1]);
            break;
          default:
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ __rpcError: `Unknown RPC method: ${fn}` }));
            return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ result }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ __rpcError: err.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\nOUTSMART — Quiz by NEXT IAS (Local Preview Server)`);
  console.log(`Running at: http://127.0.0.1:${PORT}`);
  console.log(`Local data stored in: ${DB_PATH}`);
  console.log(`Press Ctrl+C to stop.\n`);
});
