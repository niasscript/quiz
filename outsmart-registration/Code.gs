/**
 * OUTSMART — Quiz by NEXT IAS
 * Inter-College Quiz Team Registration Portal (Registration-Only Web App)
 *
 * Backend: Google Apps Script + Google Sheets
 * Strict 3-Member Team Gate | Concurrency-Safe via LockService | Zoho CRM Webhook
 */

// ============================================================================
// CONFIGURATION CONSTANTS
// ============================================================================

/**
 * Optional: Paste your Google Sheet ID if deploying as a standalone script.
 * Leave as empty string '' when bound directly to a Google Spreadsheet.
 */
var SPREADSHEET_ID = '';

/**
 * Configurable Zoho CRM / Zoho Flow Webhook URL.
 * Fired via POST when a team transitions from 2/3 to 3/3 (READY).
 * Example: 'https://flow.zoho.in/...' or Zoho CRM REST Function URL.
 */
var ZOHO_WEBHOOK_URL = '';

/**
 * Just Messaging / Mobizotech Transactional SMS API Configuration
 * Endpoint: https://msg.mobizotech.com/V2/http-api-post.php
 * Set SMS_SENDER_ID (6-char approved Sender ID, e.g. 'NXTIAS') and optional DLT IDs below.
 */
var SMS_API_URL = 'https://msg.mobizotech.com/V2/http-api-post.php';
var SMS_API_KEY = (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties)
  ? (PropertiesService.getScriptProperties().getProperty('SMS_API_KEY') || '')
  : ''; // Set SMS_API_KEY in Apps Script Project Settings -> Script Properties
var SMS_SENDER_ID = ''; // REQUIRED for live SMS: enter your 6-char approved Sender ID (e.g. 'NXTIAS')
var SMS_PE_ID = ''; // Optional DLT Principal Entity ID
var SMS_TEMPLATE_ID = ''; // Optional DLT Template ID
var SMS_OTP_TEMPLATE = 'Your OTP for OUTSMART - Quiz by NEXT IAS is {OTP}. Valid for 10 minutes.';

/**
 * Fallback Demo OTP mode when SMS_SENDER_ID is not yet configured.
 * Once SMS_SENDER_ID is set and Mobizotech sends the SMS ("status": "OK"), demoOtp is hidden automatically.
 */
var OTP_DEMO_MODE = true;
var OTP_TTL_SECONDS = 600;
var VERIFIED_PHONE_TTL_SECONDS = 1800;
var SESSION_TTL_SECONDS = 7200;

/**
 * Optional override for the published Web App URL (used in Invite Links).
 * Leave '' to automatically use ScriptApp.getService().getUrl().
 */
var APP_URL_OVERRIDE = '';

/**
 * Branding, Event Schedule & Admin Constants
 */
var PROGRAM_NAME = 'OUT Smart — Quiz by NEXT IAS';
var PROGRAM_TAGLINE = 'Where Raw Talent Meets Its True Potential.';
var PHASE_1_DATETIME_ISO = '2027-01-31T11:30:00+05:30';
var ADMIN_PASSCODE = 'OUTSMART-ADMIN-2027'; // Change before production deployment

var PHASE_2_GROUPS = ['A', 'B', 'C', 'D', 'E'];
var MAX_PHASE_2_TEAMS = 25;
var MAX_TEAMS_PER_GROUP = 5;
var COMPETITION_STAGES = [
  'Registered',
  'Shortlisted for Phase II',
  'Assigned Group A-E',
  'Finalist',
  'Winner'
];

var NEXTIAS_REFERENCE_URL = 'https://www.nextias.com/lp/anubhav-prelims';
// Optional direct NEXT IAS logo image URL; frontend falls back cleanly to inline SVG wordmark if empty or unreachable.
var NEXTIAS_LOGO_URL = 'https://cdnstatic.nextias.com/cdn-cgi/image/format=auto/assets/images/logo/next-ias.png';

var MAX_TEAM_SIZE = 3;
var LOCK_WAIT_MS = 10000;
var TIMEZONE = 'Asia/Kolkata';

var SHEET_NAMES = {
  GROUPS: 'Groups',
  MEMBERS: 'Members',
  COLLEGES: 'Colleges'
};

var GROUP_STATUS = {
  INCOMPLETE: 'INCOMPLETE',
  READY: 'READY'
};

var MEMBER_ROLES = {
  CAPTAIN: 'Captain',
  MEMBER: 'Member'
};

var ALLOWED_STREAMS = [
  'Arts / Humanities',
  'Science',
  'Commerce',
  'Engineering / B.Tech',
  'Law',
  'Management',
  'Medical',
  'Other'
];

var ALLOWED_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  'Final Year'
];

var COMMON_COURSES = [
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

var STARTER_COLLEGES = [
  ['St. Stephen\'s College, University of Delhi', 'New Delhi'],
  ['Hindu College, University of Delhi', 'New Delhi'],
  ['Shri Ram College of Commerce (SRCC)', 'New Delhi'],
  ['Miranda House, University of Delhi', 'New Delhi'],
  ['Hansraj College, University of Delhi', 'New Delhi'],
  ['Kirori Mal College, University of Delhi', 'New Delhi'],
  ['Lady Shri Ram College for Women (LSR)', 'New Delhi'],
  ['Ramjas College, University of Delhi', 'New Delhi'],
  ['Sri Venkateswara College, University of Delhi', 'New Delhi'],
  ['Delhi Technological University (DTU)', 'New Delhi'],
  ['Netaji Subhas University of Technology (NSUT)', 'New Delhi'],
  ['Indian Institute of Technology Delhi (IIT Delhi)', 'New Delhi'],
  ['Jawaharlal Nehru University (JNU)', 'New Delhi'],
  ['Jamia Millia Islamia', 'New Delhi'],
  ['National Law University Delhi (NLUD)', 'New Delhi'],
  ['University of Allahabad', 'Prayagraj'],
  ['Motilal Nehru National Institute of Technology (MNNIT)', 'Prayagraj'],
  ['Banaras Hindu University (BHU)', 'Varanasi'],
  ['Indian Institute of Technology (BHU) Varanasi', 'Varanasi'],
  ['University of Lucknow', 'Lucknow'],
  ['University of Rajasthan', 'Jaipur'],
  ['Malaviya National Institute of Technology (MNIT)', 'Jaipur'],
  ['Presidency University', 'Kolkata'],
  ['Jadavpur University', 'Kolkata'],
  ['St. Xavier\'s College, Kolkata', 'Kolkata'],
  ['Patna University', 'Patna'],
  ['St. Xavier\'s College, Mumbai', 'Mumbai'],
  ['Indian Institute of Technology Bombay (IIT Bombay)', 'Mumbai'],
  ['Narsee Monjee Institute of Management Studies (NMIMS)', 'Mumbai'],
  ['Fergusson College', 'Pune'],
  ['Symbiosis International University', 'Pune'],
  ['Loyola College', 'Chennai'],
  ['Madras Christian College (MCC)', 'Chennai'],
  ['Indian Institute of Technology Madras (IIT Madras)', 'Chennai'],
  ['Anna University', 'Chennai'],
  ['Christ University', 'Bengaluru'],
  ['St. Joseph\'s University', 'Bengaluru'],
  ['Osmania University', 'Hyderabad'],
  ['Panjab University', 'Chandigarh'],
  ['Gujarat University', 'Ahmedabad']
];

var SLUG_REGEX = /^[a-z0-9_-]{3,40}$/;
var EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
var PHONE_REGEX = /^\d{10}$/;

var GROUPS_HEADERS = [
  'Group Slug',
  'Group Name',
  'Primary College',
  'Status',
  'Member Count',
  'Captain Email',
  'Created At',
  'Completed At',
  'CRM Synced',
  'Competition Stage',
  'Phase II Group',
  'Phase I Score'
];

var MEMBERS_HEADERS = [
  'Group Slug',
  'Role',
  'Full Name',
  'Email',
  'Phone',
  'College / University',
  'Stream',
  'Year',
  'Joined At',
  'Course / Degree'
];

var COLLEGES_HEADERS = [
  'College Name',
  'City'
];

// ============================================================================
// SPREADSHEET MENU & SETUP
// ============================================================================

/**
 * Adds an admin menu inside the bound Google Spreadsheet.
 */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('OUTSMART Admin')
      .addItem('Setup / Verify Sheet Tabs', 'setupSheets')
      .addItem('Retry Pending Zoho CRM Syncs', 'retryPendingZohoSyncs')
      .addToUi();
  } catch (err) {
    // Ignore when executed outside spreadsheet UI context
  }
}

/**
 * Auto-creates Groups, Members, and Colleges tabs if missing,
 * formats headers, freezes row 1, and seeds starter colleges if Colleges is brand-new.
 */
function setupSheets() {
  var ss = getSpreadsheet_();

  var groupsSheet = ensureTabWithHeaders_(ss, SHEET_NAMES.GROUPS, GROUPS_HEADERS, '#0B3C6D');
  var membersSheet = ensureTabWithHeaders_(ss, SHEET_NAMES.MEMBERS, MEMBERS_HEADERS, '#0B3C6D');
  var collegesExisted = Boolean(ss.getSheetByName(SHEET_NAMES.COLLEGES));
  var collegesSheet = ensureTabWithHeaders_(ss, SHEET_NAMES.COLLEGES, COLLEGES_HEADERS, '#005BA5');

  // Ensure text format for Phone column (col 5) and Slugs so Sheets never strips leading zeroes
  membersSheet.getRange('A:A').setNumberFormat('@');
  membersSheet.getRange('E:E').setNumberFormat('@');
  groupsSheet.getRange('A:A').setNumberFormat('@');

  // Seed sample colleges only on first-time creation when empty
  if (!collegesExisted && collegesSheet.getLastRow() <= 1) {
    collegesSheet.getRange(2, 1, STARTER_COLLEGES.length, 2).setValues(STARTER_COLLEGES);
  }

  return {
    ok: true,
    message: 'Verified Groups, Members, and Colleges tabs.'
  };
}

// ============================================================================
// WEB APP ENTRYPOINT & HTML TEMPLATING
// ============================================================================

/**
 * Serves the Registration-Only Web App.
 * Modes:
 *  - Default (no ?join=): Captain Registration + Live Slug Availability Checker
 *  - Invite (?join=<slug>): Group Info, Roster & Progress (1/3, 2/3, 3/3), Join Form or Confirmed Card
 */
function doGet(e) {
  ensureSheetsReady_();

  var params = (e && e.parameter) ? e.parameter : {};
  var rawJoin = params.join ? String(params.join) : '';
  var joinSlug = normalizeSlug_(rawJoin);
  var isInviteMode = Boolean(rawJoin.trim());
  var isAdminMode = Boolean(
    params.admin === '1' ||
    String(params.admin || '').toLowerCase() === 'true' ||
    String(params.mode || '').toLowerCase() === 'admin'
  );
  var isRegisterView = Boolean(
    String(params.view || '').toLowerCase() === 'register' ||
    params.register === '1'
  );

  var initialGroup = null;
  if (isInviteMode) {
    initialGroup = joinSlug ? getGroupDetails(joinSlug) : {
      found: false,
      slug: rawJoin.trim().toLowerCase(),
      error: 'Invalid team invite handle.'
    };
  }

  var appUrl = getAppUrl_();
  var colleges = getCollegesList();

  var template = HtmlService.createTemplateFromFile('Index');
  template.bootConfigJson = JSON.stringify({
    programName: PROGRAM_NAME,
    tagline: PROGRAM_TAGLINE,
    phase1DatetimeIso: PHASE_1_DATETIME_ISO,
    referenceUrl: NEXTIAS_REFERENCE_URL,
    logoUrl: NEXTIAS_LOGO_URL,
    appUrl: appUrl,
    isInviteMode: isInviteMode,
    isAdminMode: isAdminMode,
    isRegisterView: isRegisterView,
    joinSlug: joinSlug || rawJoin.trim().toLowerCase(),
    initialGroup: initialGroup,
    invitePrefill: isInviteMode ? {
      fullName: sanitizeText_(params.pname || ''),
      email: normalizeEmail_(params.pemail || ''),
      phone: normalizePhone_(params.pphone || '')
    } : null,
    colleges: colleges,
    commonCourses: COMMON_COURSES,
    allowedStreams: ALLOWED_STREAMS,
    allowedYears: ALLOWED_YEARS,
    phase2Groups: PHASE_2_GROUPS,
    competitionStages: COMPETITION_STAGES,
    maxTeamSize: MAX_TEAM_SIZE
  }).replace(/<\//g, '<\\/');

  return template.evaluate()
    .setTitle('OUT Smart — Quiz by NEXT IAS | Inter-College UG Quiz Registration')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Helper used in HTML templates: <?!= include('Styles'); ?>
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// ============================================================================
// PUBLIC RPC ENDPOINTS (google.script.run)
// ============================================================================

/**
 * Returns colleges list from Colleges sheet tab for autocomplete.
 */
function getCollegesList() {
  ensureSheetsReady_();
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_NAMES.COLLEGES);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return [];
  }

  var values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  var seen = {};
  var result = [];

  for (var i = 0; i < values.length; i++) {
    var name = String(values[i][0] || '').trim();
    var city = String(values[i][1] || '').trim();
    if (!name) continue;
    var key = name.toLowerCase();
    if (seen[key]) continue;
    seen[key] = true;
    result.push({ name: name, city: city });
  }

  for (var sIdx = 0; sIdx < STARTER_COLLEGES.length; sIdx++) {
    var sName = STARTER_COLLEGES[sIdx][0];
    var sCity = STARTER_COLLEGES[sIdx][1];
    var sKey = sName.toLowerCase();
    if (!seen[sKey]) {
      seen[sKey] = true;
      result.push({ name: sName, city: sCity });
    }
  }

  return result;
}

/**
 * Real-time debounced slug availability check.
 */
function checkSlugAvailability(rawSlug) {
  ensureSheetsReady_();
  var slug = normalizeSlug_(rawSlug);

  if (!slug) {
    return {
      valid: false,
      available: false,
      slug: '',
      message: 'Enter a group handle (min 3 characters).'
    };
  }

  if (!SLUG_REGEX.test(slug)) {
    return {
      valid: false,
      available: false,
      slug: slug,
      message: 'Use 3–40 lowercase letters, numbers, hyphens (-), or underscores (_).'
    };
  }

  var ss = getSpreadsheet_();
  var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
  var existingRow = findGroupRowBySlug_(groupsSheet, slug);

  if (existingRow !== -1) {
    return {
      valid: true,
      available: false,
      slug: slug,
      message: 'Handle "@' + slug + '" is already taken. Choose another.'
    };
  }

  return {
    valid: true,
    available: true,
    slug: slug,
    message: 'Handle "@' + slug + '" is available!'
  };
}

/**
 * Fetches sanitized public group info, current roster, progress, and invite URL.
 * Omits raw member email and phone from public invite responses for student privacy.
 */
function getGroupDetails(rawSlug) {
  ensureSheetsReady_();
  var slug = normalizeSlug_(rawSlug);

  if (!slug || !SLUG_REGEX.test(slug)) {
    return {
      found: false,
      slug: String(rawSlug || '').trim().toLowerCase(),
      error: 'Invalid or malformed team handle.'
    };
  }

  var ss = getSpreadsheet_();
  var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
  var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);

  var groupRecord = getGroupRecordBySlug_(groupsSheet, slug);
  if (!groupRecord) {
    return {
      found: false,
      slug: slug,
      error: 'No team found with handle "@' + slug + '".'
    };
  }

  var members = getMembersForSlug_(membersSheet, slug);
  var actualCount = members.length;
  var effectiveStatus = actualCount >= MAX_TEAM_SIZE ? GROUP_STATUS.READY : GROUP_STATUS.INCOMPLETE;

  var publicRoster = members.map(function (m) {
    return {
      role: m.role,
      fullName: m.fullName,
      college: m.college,
      course: m.course || '',
      stream: m.stream,
      year: m.year,
      joinedAt: m.joinedAt
    };
  });

  return {
    found: true,
    slug: groupRecord.slug,
    groupName: groupRecord.groupName,
    primaryCollege: groupRecord.primaryCollege,
    status: effectiveStatus,
    memberCount: actualCount,
    maxTeamSize: MAX_TEAM_SIZE,
    isLocked: actualCount >= MAX_TEAM_SIZE,
    createdAt: groupRecord.createdAt,
    completedAt: groupRecord.completedAt,
    competitionStage: groupRecord.competitionStage || 'Registered',
    phase2Group: groupRecord.phase2Group || '',
    phase1Score: groupRecord.phase1Score !== '' ? groupRecord.phase1Score : '',
    inviteUrl: buildInviteUrl_(groupRecord.slug),
    roster: publicRoster
  };
}

/**
 * Registers a complete 3-member UG team (Captain + Member 2 + Member 3 from the same college) in one step.
 * Marks Status = READY (3/3), Competition Stage = 'Registered', and triggers Zoho CRM Webhook.
 */
function registerFullTeam(payload) {
  ensureSheetsReady_();
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid team registration payload.' };
  }

  var groupName = sanitizeText_(payload.groupName);
  var slug = normalizeSlug_(payload.groupSlug);
  var collegeName = sanitizeText_(payload.collegeName);
  var ugConfirmed = Boolean(payload.ugConfirmed);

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

  var cap = payload.captain || {};
  var m2 = payload.member2 || {};
  var m3 = payload.member3 || {};

  var capName = sanitizeText_(cap.fullName);
  var capEmail = normalizeEmail_(cap.email);
  var capPhone = normalizePhone_(cap.phone);
  var capCourseYear = sanitizeText_(cap.courseYear);

  var m2Name = sanitizeText_(m2.fullName);
  var m2Email = normalizeEmail_(m2.email);
  var m2Phone = normalizePhone_(m2.phone);

  var m3Name = sanitizeText_(m3.fullName);
  var m3Email = normalizeEmail_(m3.email);
  var m3Phone = normalizePhone_(m3.phone);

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

  var otpCheck = verifyPhoneProof_(capPhone, payload.otpToken, payload.sessionToken);
  if (!otpCheck.ok) {
    return { ok: false, field: 'cap-phone', error: otpCheck.error };
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(LOCK_WAIT_MS);
  } catch (lockErr) {
    return { ok: false, error: 'Server is busy processing registrations. Please try again in a moment.' };
  }

  var nowStr = nowIstString_();
  var readyGroupData = null;
  var readyMembersList = null;

  try {
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);

    if (findGroupRowBySlug_(groupsSheet, slug) !== -1) {
      return { ok: false, field: 'groupSlug', error: 'Team handle "@' + slug + '" is already taken. Choose another.' };
    }

    var emailsToCheck = [
      { email: capEmail, field: 'cap-email', label: 'Captain' },
      { email: m2Email, field: 'm2-email', label: 'Member 2' },
      { email: m3Email, field: 'm3-email', label: 'Member 3' }
    ];
    for (var i = 0; i < emailsToCheck.length; i++) {
      if (emailExistsGlobally_(groupsSheet, membersSheet, emailsToCheck[i].email)) {
        return {
          ok: false,
          field: emailsToCheck[i].field,
          error: emailsToCheck[i].label + ' email (' + emailsToCheck[i].email + ') is already registered in another team.'
        };
      }
    }

    var newGroupRow = groupsSheet.getLastRow() + 1;
    groupsSheet.getRange(newGroupRow, 1).setNumberFormat('@');
    groupsSheet.getRange(newGroupRow, 1, 1, GROUPS_HEADERS.length).setValues([[
      slug,
      groupName,
      collegeName,
      GROUP_STATUS.READY,
      MAX_TEAM_SIZE,
      capEmail,
      nowStr,
      nowStr,
      'SYNCING',
      'Registered',
      '',
      ''
    ]]);

    var trio = [
      { role: MEMBER_ROLES.CAPTAIN, fullName: capName, email: capEmail, phone: capPhone, courseYear: capCourseYear },
      { role: MEMBER_ROLES.MEMBER, fullName: m2Name, email: m2Email, phone: m2Phone, courseYear: 'UG Member' },
      { role: MEMBER_ROLES.MEMBER, fullName: m3Name, email: m3Email, phone: m3Phone, courseYear: 'UG Member' }
    ];

    for (var k = 0; k < trio.length; k++) {
      var item = trio[k];
      var existingProfile = findMemberByEmail_(membersSheet, item.email);
      var targetRow = existingProfile ? existingProfile.rowIndex : (membersSheet.getLastRow() + 1);
      membersSheet.getRange(targetRow, 1).setNumberFormat('@');
      membersSheet.getRange(targetRow, 5).setNumberFormat('@');
      membersSheet.getRange(targetRow, 1, 1, MEMBERS_HEADERS.length).setValues([[
        slug,
        item.role,
        item.fullName,
        item.email,
        item.phone,
        collegeName,
        item.courseYear,
        'UG',
        nowStr
      ]]);
    }

    SpreadsheetApp.flush();
    consumePhoneOtpToken_(payload.otpToken);

    readyGroupData = {
      slug: slug,
      groupName: groupName,
      primaryCollege: collegeName,
      status: GROUP_STATUS.READY,
      memberCount: MAX_TEAM_SIZE,
      captainEmail: capEmail,
      createdAt: nowStr,
      completedAt: nowStr
    };
    readyMembersList = trio.map(function (t) {
      return {
        role: t.role,
        fullName: t.fullName,
        email: t.email,
        phone: t.phone,
        college: collegeName,
        stream: t.courseYear,
        year: 'UG',
        joinedAt: nowStr
      };
    });
  } finally {
    lock.releaseLock();
  }

  if (readyGroupData) {
    var syncRes = sendZohoReadyWebhook_(readyGroupData, readyMembersList);
    updateGroupCrmStatus_(slug, syncRes.statusLabel);
  }

  return {
    ok: true,
    message: 'Team registered and confirmed (3/3 READY)! Captain can sign in anytime to track Phase I & II status.',
    group: getGroupDetails(slug)
  };
}

/**
 * Creates a new group and registers the Captain (1/3 -> INCOMPLETE).
 * Protected by LockService.getScriptLock().waitLock(10000).
 */
function createGroupAndCaptain(payload) {
  ensureSheetsReady_();

  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid registration payload.' };
  }

  var groupName = sanitizeText_(payload.groupName);
  var slug = normalizeSlug_(payload.groupSlug);
  var memberValidation = validateMemberPayload_(payload);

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
  if (!memberValidation.ok) {
    return memberValidation;
  }

  var member = memberValidation.data;
  var otpCheck = verifyPhoneProof_(member.phone, payload.otpToken, payload.sessionToken);
  if (!otpCheck.ok) {
    return { ok: false, field: 'phone', error: otpCheck.error };
  }

  var lock = LockService.getScriptLock();

  try {
    lock.waitLock(LOCK_WAIT_MS);
  } catch (lockErr) {
    return {
      ok: false,
      error: 'Server is busy processing registrations. Please wait a moment and try again.'
    };
  }

  try {
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);

    // Re-check slug uniqueness inside lock
    if (findGroupRowBySlug_(groupsSheet, slug) !== -1) {
      return {
        ok: false,
        field: 'groupSlug',
        error: 'Group handle "@' + slug + '" was just claimed by another team. Please choose a different handle.'
      };
    }

    // Re-check global email uniqueness inside lock
    if (emailExistsGlobally_(groupsSheet, membersSheet, member.email)) {
      return {
        ok: false,
        field: 'email',
        error: 'This email ID (' + member.email + ') is already registered in an OUTSMART team. Each student may join only one team.'
      };
    }

    var nowStr = nowIstString_();

    // Write Groups row (INCOMPLETE, 1/3)
    var newGroupRow = groupsSheet.getLastRow() + 1;
    groupsSheet.getRange(newGroupRow, 1, 1, GROUPS_HEADERS.length).setValues([[
      slug,
      groupName,
      member.college,
      GROUP_STATUS.INCOMPLETE,
      1,
      member.email,
      nowStr,
      '',
      'PENDING',
      'Registered',
      '',
      ''
    ]]);
    groupsSheet.getRange(newGroupRow, 1).setNumberFormat('@');

    // Write Members row (Captain) — reuse Unassigned row if student left a previous team
    var existingProfile = findMemberByEmail_(membersSheet, member.email);
    var targetMemberRow = existingProfile ? existingProfile.rowIndex : (membersSheet.getLastRow() + 1);
    var memberValues = [[
      slug,
      MEMBER_ROLES.CAPTAIN,
      member.fullName,
      member.email,
      member.phone,
      member.college,
      member.stream,
      member.year,
      nowStr,
      member.course
    ]];
    var memberRange = membersSheet.getRange(targetMemberRow, 1, 1, MEMBERS_HEADERS.length);
    membersSheet.getRange(targetMemberRow, 1).setNumberFormat('@');
    membersSheet.getRange(targetMemberRow, 5).setNumberFormat('@');
    memberRange.setValues(memberValues);

    SpreadsheetApp.flush();
    consumePhoneOtpToken_(payload.otpToken);
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    message: 'Team created! Share your invite link with 2 more members to complete your 3-member roster.',
    group: getGroupDetails(slug)
  };
}

/**
 * Joins an existing group as Member 2 (2/3 -> INCOMPLETE) or Member 3 (3/3 -> READY + Zoho Webhook).
 * Protected by LockService.getScriptLock().waitLock(10000).
 */
function joinExistingGroup(payload) {
  ensureSheetsReady_();

  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid join payload.' };
  }

  var slug = normalizeSlug_(payload.groupSlug);
  if (!SLUG_REGEX.test(slug)) {
    return { ok: false, error: 'Invalid team handle.' };
  }

  var memberValidation = validateMemberPayload_(payload);
  if (!memberValidation.ok) {
    return memberValidation;
  }

  var member = memberValidation.data;
  var otpCheck = verifyPhoneProof_(member.phone, payload.otpToken, payload.sessionToken);
  if (!otpCheck.ok) {
    return { ok: false, field: 'phone', error: otpCheck.error };
  }

  var lock = LockService.getScriptLock();

  try {
    lock.waitLock(LOCK_WAIT_MS);
  } catch (lockErr) {
    return {
      ok: false,
      error: 'Server is busy processing team joins. Please try again in a few seconds.'
    };
  }

  var transitionedToReady = false;
  var readyGroupData = null;
  var readyMembersList = null;

  try {
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);

    var groupRecord = getGroupRecordBySlug_(groupsSheet, slug);
    if (!groupRecord) {
      return {
        ok: false,
        notFound: true,
        error: 'Team "@' + slug + '" could not be found. It may have been removed or not yet registered.'
      };
    }

    var currentMembers = getMembersForSlug_(membersSheet, slug);
    if (currentMembers.length >= MAX_TEAM_SIZE || groupRecord.status === GROUP_STATUS.READY) {
      return {
        ok: false,
        teamFull: true,
        error: 'This team already has 3/3 members and its roster is locked.',
        group: getGroupDetails(slug)
      };
    }

    // Enforce strict same-college rule before accepting teammate
    if (normalizeCollege_(member.college) !== normalizeCollege_(groupRecord.primaryCollege)) {
      return {
        ok: false,
        field: 'college',
        error: 'Same-college eligibility rule: All 3 members must belong to "' + groupRecord.primaryCollege + '". Registration from a different college is not allowed.'
      };
    }

    // Global email uniqueness check across entire spreadsheet
    if (emailExistsGlobally_(groupsSheet, membersSheet, member.email)) {
      return {
        ok: false,
        field: 'email',
        error: 'This email ID (' + member.email + ') is already registered in an OUTSMART team. Each student may join only one team.'
      };
    }

    var nowStr = nowIstString_();
    var newCount = currentMembers.length + 1;
    var isCompleting = (newCount === MAX_TEAM_SIZE);
    var newStatus = isCompleting ? GROUP_STATUS.READY : GROUP_STATUS.INCOMPLETE;

    // Append or reuse Members row (Role = Member)
    var existingProfile = findMemberByEmail_(membersSheet, member.email);
    var targetMemberRow = existingProfile ? existingProfile.rowIndex : (membersSheet.getLastRow() + 1);
    var memberValues = [[
      slug,
      MEMBER_ROLES.MEMBER,
      member.fullName,
      member.email,
      member.phone,
      member.college,
      member.stream,
      member.year,
      nowStr,
      member.course
    ]];
    membersSheet.getRange(targetMemberRow, 1).setNumberFormat('@');
    membersSheet.getRange(targetMemberRow, 5).setNumberFormat('@');
    membersSheet.getRange(targetMemberRow, 1, 1, MEMBERS_HEADERS.length).setValues(memberValues);

    // Update Groups row
    groupsSheet.getRange(groupRecord.rowIndex, 4).setValue(newStatus);
    groupsSheet.getRange(groupRecord.rowIndex, 5).setValue(newCount);
    if (isCompleting) {
      groupsSheet.getRange(groupRecord.rowIndex, 8).setValue(nowStr);
      groupsSheet.getRange(groupRecord.rowIndex, 9).setValue('SYNCING');
    }

    SpreadsheetApp.flush();
    consumePhoneOtpToken_(payload.otpToken);

    if (isCompleting) {
      transitionedToReady = true;
      readyGroupData = {
        slug: groupRecord.slug,
        groupName: groupRecord.groupName,
        primaryCollege: groupRecord.primaryCollege,
        status: GROUP_STATUS.READY,
        memberCount: MAX_TEAM_SIZE,
        captainEmail: groupRecord.captainEmail,
        createdAt: groupRecord.createdAt,
        completedAt: nowStr
      };
      readyMembersList = currentMembers.concat([{
        role: MEMBER_ROLES.MEMBER,
        fullName: member.fullName,
        email: member.email,
        phone: member.phone,
        college: member.college,
        course: member.course,
        stream: member.stream,
        year: member.year,
        joinedAt: nowStr
      }]);
    }
  } finally {
    lock.releaseLock();
  }

  // Fire Zoho CRM Webhook outside the registration lock so external latency does not block other teams
  if (transitionedToReady && readyGroupData) {
    var syncResult = sendZohoReadyWebhook_(readyGroupData, readyMembersList);
    updateGroupCrmStatus_(slug, syncResult.statusLabel);
  }

  return {
    ok: true,
    teamCompleted: transitionedToReady,
    message: transitionedToReady
      ? 'Team complete (3/3)! Your roster is now confirmed and locked as READY.'
      : 'Welcome aboard! You joined as Member 2/3. One more member needed to complete the team.',
    group: getGroupDetails(slug)
  };
}

// ============================================================================
// MOBILE OTP VERIFICATION & STUDENT SIGN-IN / DASHBOARD
// ============================================================================

function sendRegistrationOtp(rawPhone, optionalEmail) {
  ensureSheetsReady_();
  var phone = normalizePhone_(rawPhone);
  if (!PHONE_REGEX.test(phone)) {
    return { ok: false, error: 'Enter a valid 10-digit mobile number before requesting OTP.' };
  }

  var cache = CacheService.getScriptCache();
  var cooldownKey = 'REG_OTP_COOL_' + phone;
  if (cache.get(cooldownKey)) {
    return { ok: false, error: 'Please wait a few seconds before requesting another OTP.' };
  }

  var otp = generateSixDigitOtp_();
  cache.put('REG_OTP_' + phone, JSON.stringify({ otp: otp, attempts: 0 }), OTP_TTL_SECONDS);
  cache.put(cooldownKey, '1', 20);

  var email = normalizeEmail_(optionalEmail);
  var delivery = dispatchOtp_(phone, EMAIL_REGEX.test(email) ? email : '', otp, 'REGISTRATION');

  if (!delivery.sent && delivery.errorMessage && !OTP_DEMO_MODE) {
    return { ok: false, error: delivery.errorMessage };
  }

  var showDemo = Boolean(OTP_DEMO_MODE && !delivery.sent);
  return {
    ok: true,
    phone: phone,
    message: delivery.sent
      ? ('OTP sent via SMS to +91-' + phone + '.')
      : (delivery.errorMessage
          ? ('SMS notice (' + delivery.errorMessage + ') — Demo OTP: ' + otp)
          : ('OTP sent to +91-' + phone + (showDemo ? ' (Demo OTP: ' + otp + ')' : '.'))),
    demoOtp: showDemo ? otp : '',
    deliveryChannel: delivery.channel
  };
}

function verifyRegistrationOtp(rawPhone, rawOtp) {
  var phone = normalizePhone_(rawPhone);
  var otp = String(rawOtp || '').replace(/\D/g, '').trim();
  if (!PHONE_REGEX.test(phone)) {
    return { ok: false, error: 'Invalid 10-digit mobile number.' };
  }
  if (!/^\d{6}$/.test(otp)) {
    return { ok: false, error: 'Enter the 6-digit OTP.' };
  }

  var cache = CacheService.getScriptCache();
  var key = 'REG_OTP_' + phone;
  var rawRecord = cache.get(key);
  if (!rawRecord) {
    return { ok: false, error: 'OTP expired or not requested. Click Send OTP again.' };
  }

  var record = JSON.parse(rawRecord);
  if (record.attempts >= 5) {
    cache.remove(key);
    return { ok: false, error: 'Too many invalid attempts. Please request a new OTP.' };
  }

  if (record.otp !== otp) {
    record.attempts += 1;
    cache.put(key, JSON.stringify(record), OTP_TTL_SECONDS);
    return { ok: false, error: 'Incorrect OTP. Please try again.' };
  }

  cache.remove(key);
  var otpToken = Utilities.getUuid();
  cache.put('REG_VERIFIED_' + otpToken, phone, VERIFIED_PHONE_TTL_SECONDS);

  return {
    ok: true,
    phone: phone,
    otpToken: otpToken,
    message: 'Mobile number +91-' + phone + ' verified!'
  };
}

function sendLoginOtp(rawIdentifier) {
  ensureSheetsReady_();
  var member = findMemberByIdentifier_(rawIdentifier);
  if (!member) {
    return {
      ok: false,
      error: 'No registered student found with that Email ID or 10-digit Mobile Number.'
    };
  }

  var cache = CacheService.getScriptCache();
  var cooldownKey = 'LOGIN_OTP_COOL_' + member.email;
  if (cache.get(cooldownKey)) {
    return { ok: false, error: 'Please wait a few seconds before requesting another login OTP.' };
  }

  var otp = generateSixDigitOtp_();
  cache.put('LOGIN_OTP_' + member.email, JSON.stringify({
    otp: otp,
    email: member.email,
    phone: member.phone,
    attempts: 0
  }), OTP_TTL_SECONDS);
  cache.put(cooldownKey, '1', 20);

  var delivery = dispatchOtp_(member.phone, member.email, otp, 'SIGN_IN');
  if (!delivery.sent && delivery.errorMessage && !OTP_DEMO_MODE) {
    return { ok: false, error: delivery.errorMessage };
  }

  var showDemo = Boolean(OTP_DEMO_MODE && !delivery.sent);
  return {
    ok: true,
    maskedPhone: maskPhone_(member.phone),
    maskedEmail: maskEmail_(member.email),
    message: delivery.sent
      ? ('Login OTP sent via SMS to ' + maskPhone_(member.phone) + '.')
      : (delivery.errorMessage
          ? ('SMS notice (' + delivery.errorMessage + ') — Demo OTP: ' + otp)
          : ('Login OTP sent to ' + maskPhone_(member.phone) + (showDemo ? ' (Demo OTP: ' + otp + ')' : '.'))),
    demoOtp: showDemo ? otp : ''
  };
}

function verifyLoginOtp(rawIdentifier, rawOtp) {
  ensureSheetsReady_();
  var otp = String(rawOtp || '').replace(/\D/g, '').trim();
  if (!/^\d{6}$/.test(otp)) {
    return { ok: false, error: 'Enter the 6-digit login OTP.' };
  }

  var member = findMemberByIdentifier_(rawIdentifier);
  if (!member) {
    return { ok: false, error: 'Student account not found.' };
  }

  var cache = CacheService.getScriptCache();
  var key = 'LOGIN_OTP_' + member.email;
  var rawRecord = cache.get(key);
  if (!rawRecord) {
    return { ok: false, error: 'Login OTP expired or not requested. Request a new OTP.' };
  }

  var record = JSON.parse(rawRecord);
  if (record.attempts >= 5) {
    cache.remove(key);
    return { ok: false, error: 'Too many invalid attempts. Request a new login OTP.' };
  }

  if (record.otp !== otp) {
    record.attempts += 1;
    cache.put(key, JSON.stringify(record), OTP_TTL_SECONDS);
    return { ok: false, error: 'Incorrect OTP. Please try again.' };
  }

  cache.remove(key);
  var sessionToken = Utilities.getUuid();
  cache.put('SESSION_' + sessionToken, JSON.stringify({
    email: member.email,
    phone: member.phone
  }), SESSION_TTL_SECONDS);

  return {
    ok: true,
    sessionToken: sessionToken,
    dashboard: buildStudentDashboardData_(member.email)
  };
}

function signOutSession(sessionToken) {
  if (sessionToken) {
    CacheService.getScriptCache().remove('SESSION_' + String(sessionToken).trim());
  }
  return { ok: true };
}

function getStudentDashboard(sessionToken) {
  ensureSheetsReady_();
  var session = getSession_(sessionToken);
  if (!session) {
    return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  }
  var data = buildStudentDashboardData_(session.email);
  if (!data) {
    return { ok: false, authError: true, error: 'Student record not found. Please register or sign in again.' };
  }
  return { ok: true, dashboard: data };
}

function searchTeamsByHandle(sessionToken, rawQuery) {
  ensureSheetsReady_();
  var session = getSession_(sessionToken);
  if (!session) {
    return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  }

  var ss = getSpreadsheet_();
  var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
  var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  var myMember = findMemberByEmail_(membersSheet, session.email);
  var mySlug = myMember ? myMember.slug : '';

  var q = normalizeSlug_(rawQuery);
  var gLastRow = groupsSheet.getLastRow();
  if (gLastRow < 2) {
    return { ok: true, teams: [] };
  }

  var gRows = groupsSheet.getRange(2, 1, gLastRow - 1, GROUPS_HEADERS.length).getValues();
  var results = [];

  for (var i = 0; i < gRows.length; i++) {
    var row = gRows[i];
    var slug = normalizeSlug_(row[0]);
    var groupName = String(row[1] || '').trim();
    if (!slug) continue;
    if (q && slug.indexOf(q) === -1 && groupName.toLowerCase().indexOf(q) === -1) {
      continue;
    }
    var members = getMembersForSlug_(membersSheet, slug);
    var count = members.length;
    results.push({
      slug: slug,
      groupName: groupName,
      primaryCollege: String(row[2] || '').trim(),
      status: count >= MAX_TEAM_SIZE ? GROUP_STATUS.READY : GROUP_STATUS.INCOMPLETE,
      memberCount: count,
      maxTeamSize: MAX_TEAM_SIZE,
      isFull: count >= MAX_TEAM_SIZE,
      isMyTeam: slug === mySlug,
      captainEmail: normalizeEmail_(row[5])
    });
  }

  // Sort: non-full teams first, exact slug match first
  results.sort(function (a, b) {
    if (q) {
      if (a.slug === q && b.slug !== q) return -1;
      if (b.slug === q && a.slug !== q) return 1;
    }
    if (a.isFull !== b.isFull) return a.isFull ? 1 : -1;
    return a.slug.localeCompare(b.slug);
  });

  return { ok: true, teams: results.slice(0, 20) };
}

function updateTeamName(sessionToken, rawGroupName) {
  ensureSheetsReady_();
  var session = getSession_(sessionToken);
  if (!session) {
    return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  }

  var newName = sanitizeText_(rawGroupName);
  if (newName.length < 2 || newName.length > 80) {
    return { ok: false, error: 'Team Name must be between 2 and 80 characters.' };
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(LOCK_WAIT_MS);
  } catch (e) {
    return { ok: false, error: 'Server is busy. Please try again.' };
  }

  try {
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
    var me = findMemberByEmail_(membersSheet, session.email);
    if (!me) return { ok: false, error: 'You are not currently in any team.' };
    if (me.role !== MEMBER_ROLES.CAPTAIN) {
      return { ok: false, error: 'Only the Team Captain can edit the team name.' };
    }
    var gRow = findGroupRowBySlug_(groupsSheet, me.slug);
    if (gRow === -1) return { ok: false, error: 'Team record not found.' };
    groupsSheet.getRange(gRow, 2).setValue(newName);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    message: 'Team name updated to "' + newName + '".',
    dashboard: buildStudentDashboardData_(session.email)
  };
}

function transferCaptaincy(sessionToken, rawTargetEmail) {
  ensureSheetsReady_();
  var session = getSession_(sessionToken);
  if (!session) {
    return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  }

  var targetEmail = normalizeEmail_(rawTargetEmail);
  if (!EMAIL_REGEX.test(targetEmail)) {
    return { ok: false, error: 'Select a valid teammate to make Captain.' };
  }
  if (targetEmail === session.email) {
    return { ok: false, error: 'You are already the Captain of this team.' };
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(LOCK_WAIT_MS);
  } catch (e) {
    return { ok: false, error: 'Server is busy. Please try again.' };
  }

  try {
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);

    var me = findMemberByEmail_(membersSheet, session.email);
    if (!me) return { ok: false, error: 'You are not currently in any team.' };
    if (me.role !== MEMBER_ROLES.CAPTAIN) {
      return { ok: false, error: 'Only the current Captain can change or transfer captaincy.' };
    }

    var target = findMemberByEmail_(membersSheet, targetEmail);
    if (!target || target.slug !== me.slug) {
      return { ok: false, error: 'Selected student is not a member of your team.' };
    }

    var gRow = findGroupRowBySlug_(groupsSheet, me.slug);
    if (gRow === -1) return { ok: false, error: 'Team record not found.' };

    membersSheet.getRange(me.rowIndex, 2).setValue(MEMBER_ROLES.MEMBER);
    membersSheet.getRange(target.rowIndex, 2).setValue(MEMBER_ROLES.CAPTAIN);
    groupsSheet.getRange(gRow, 6).setValue(target.email);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    message: 'Captaincy transferred successfully!',
    dashboard: buildStudentDashboardData_(session.email)
  };
}

function switchStudentTeam(sessionToken, rawTargetSlug) {
  ensureSheetsReady_();
  var session = getSession_(sessionToken);
  if (!session) {
    return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  }

  var targetSlug = normalizeSlug_(rawTargetSlug);
  if (!SLUG_REGEX.test(targetSlug)) {
    return { ok: false, error: 'Enter a valid team handle (min 3 characters).' };
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(LOCK_WAIT_MS);
  } catch (e) {
    return { ok: false, error: 'Server is busy. Please try again.' };
  }

  var transitionedToReady = false;
  var readyGroupData = null;
  var readyMembersList = null;

  try {
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);

    var targetGroup = getGroupRecordBySlug_(groupsSheet, targetSlug);
    if (!targetGroup) {
      return { ok: false, error: 'Team "@' + targetSlug + '" was not found.' };
    }

    var targetMembers = getMembersForSlug_(membersSheet, targetSlug);
    if (targetMembers.length >= MAX_TEAM_SIZE || targetGroup.status === GROUP_STATUS.READY) {
      return { ok: false, error: 'Team "@' + targetSlug + '" already has 3/3 members and is locked.' };
    }

    var me = findMemberByEmail_(membersSheet, session.email);
    if (!me) {
      return { ok: false, error: 'Student profile not found.' };
    }
    if (me.slug === targetSlug) {
      return { ok: false, error: 'You are already a member of "@' + targetSlug + '".' };
    }
    if (normalizeCollege_(me.college) !== normalizeCollege_(targetGroup.primaryCollege)) {
      return {
        ok: false,
        error: 'Same-college rule: You belong to "' + me.college + '", so you cannot join a team from "' + targetGroup.primaryCollege + '".'
      };
    }

    // Snapshot student profile before removing from old team
    var studentProfile = {
      fullName: me.fullName,
      email: me.email,
      phone: me.phone,
      college: me.college,
      course: me.course || '',
      stream: me.stream,
      year: me.year
    };

    // Detach from old team if currently in one
    if (me.slug) {
      detachMemberFromTeam_(groupsSheet, membersSheet, me);
    }

    // Refresh target group row index in case old group row deletion shifted indices
    targetGroup = getGroupRecordBySlug_(groupsSheet, targetSlug);
    targetMembers = getMembersForSlug_(membersSheet, targetSlug);
    var nowStr = nowIstString_();
    var newCount = targetMembers.length + 1;
    var isCompleting = (newCount === MAX_TEAM_SIZE);
    var newStatus = isCompleting ? GROUP_STATUS.READY : GROUP_STATUS.INCOMPLETE;

    var newMemberRow = membersSheet.getLastRow() + 1;
    membersSheet.getRange(newMemberRow, 1).setNumberFormat('@');
    membersSheet.getRange(newMemberRow, 5).setNumberFormat('@');
    membersSheet.getRange(newMemberRow, 1, 1, MEMBERS_HEADERS.length).setValues([[
      targetSlug,
      MEMBER_ROLES.MEMBER,
      studentProfile.fullName,
      studentProfile.email,
      studentProfile.phone,
      studentProfile.college,
      studentProfile.stream,
      studentProfile.year,
      nowStr,
      studentProfile.course
    ]]);

    groupsSheet.getRange(targetGroup.rowIndex, 4).setValue(newStatus);
    groupsSheet.getRange(targetGroup.rowIndex, 5).setValue(newCount);
    if (isCompleting) {
      groupsSheet.getRange(targetGroup.rowIndex, 8).setValue(nowStr);
      groupsSheet.getRange(targetGroup.rowIndex, 9).setValue('SYNCING');
      transitionedToReady = true;
      readyGroupData = {
        slug: targetGroup.slug,
        groupName: targetGroup.groupName,
        primaryCollege: targetGroup.primaryCollege,
        status: GROUP_STATUS.READY,
        memberCount: MAX_TEAM_SIZE,
        captainEmail: targetGroup.captainEmail,
        createdAt: targetGroup.createdAt,
        completedAt: nowStr
      };
      readyMembersList = targetMembers.concat([{
        role: MEMBER_ROLES.MEMBER,
        fullName: studentProfile.fullName,
        email: studentProfile.email,
        phone: studentProfile.phone,
        college: studentProfile.college,
        stream: studentProfile.stream,
        year: studentProfile.year,
        joinedAt: nowStr
      }]);
    }

    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  if (transitionedToReady && readyGroupData) {
    var syncRes = sendZohoReadyWebhook_(readyGroupData, readyMembersList);
    updateGroupCrmStatus_(targetSlug, syncRes.statusLabel);
  }

  return {
    ok: true,
    message: transitionedToReady
      ? 'Switched to "@' + targetSlug + '"! Team is now READY (3/3).'
      : 'Switched to "@' + targetSlug + '" successfully!',
    dashboard: buildStudentDashboardData_(session.email)
  };
}

function leaveCurrentTeam(sessionToken) {
  ensureSheetsReady_();
  var session = getSession_(sessionToken);
  if (!session) {
    return { ok: false, authError: true, error: 'Session expired. Please sign in again.' };
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(LOCK_WAIT_MS);
  } catch (e) {
    return { ok: false, error: 'Server is busy. Please try again.' };
  }

  try {
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
    var me = findMemberByEmail_(membersSheet, session.email);
    if (!me || !me.slug) {
      return { ok: false, error: 'You are not currently assigned to any team.' };
    }

    // Keep an un-grouped profile row with blank slug? No—better: if they leave, delete row OR set slug=''?
    // Wait: if we delete their row from Members, they can't log back in unless they remember email—wait!
    // Setting slug='' keeps their student profile in Members while freeing them from any team!
    // Let's detach cleanly while keeping their profile row with slug='' and Role='Unassigned' so they stay signed in and can join/create a new team!
    detachMemberKeepProfile_(groupsSheet, membersSheet, me);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    message: 'You have left your previous team. You can now join another team by handle or create a new team.',
    dashboard: buildStudentDashboardData_(session.email)
  };
}

// ============================================================================
// OTP, SESSION & TEAM-DETACH HELPERS
// ============================================================================

function generateSixDigitOtp_() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function dispatchRawSms_(phone, msgText) {
  var apiKey = String(SMS_API_KEY || '').trim();
  var senderId = String(SMS_SENDER_ID || '').trim();
  var apiUrl = String(SMS_API_URL || '').trim();

  if (apiUrl && apiKey && senderId) {
    var smsPayload = {
      apikey: apiKey,
      senderid: senderId,
      number: '91' + phone,
      message: msgText,
      format: 'json'
    };
    if (String(SMS_PE_ID || '').trim()) {
      smsPayload.pe_id = String(SMS_PE_ID).trim();
    }
    if (String(SMS_TEMPLATE_ID || '').trim()) {
      smsPayload.template_id = String(SMS_TEMPLATE_ID).trim();
    }

    try {
      var res = UrlFetchApp.fetch(apiUrl, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(smsPayload),
        muteHttpExceptions: true
      });
      var rawBody = res.getContentText();
      var parsed = {};
      try { parsed = JSON.parse(rawBody || '{}'); } catch (jsonErr) {}

      if (parsed && String(parsed.status || '').toUpperCase() === 'OK') {
        return { sent: true, channel: 'mobizotech_sms', msgid: parsed.msgid || '' };
      }
      var errMsg = (parsed && parsed.status ? parsed.status + ': ' : '') +
        ((parsed && parsed.message) || ('HTTP ' + res.getResponseCode()));
      Logger.log('Mobizotech SMS API error: ' + rawBody);
      return { sent: false, channel: 'mobizotech_error', errorMessage: errMsg };
    } catch (err) {
      Logger.log('Mobizotech SMS request failed: ' + err);
      return { sent: false, channel: 'mobizotech_error', errorMessage: String(err.message || err) };
    }
  }
  return { sent: false, channel: 'demo' };
}

function sendTeammateInvite(payload) {
  ensureSheetsReady_();
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Invalid invite payload.' };
  }

  var slug = normalizeSlug_(payload.groupSlug);
  var fullName = sanitizeText_(payload.fullName);
  var email = normalizeEmail_(payload.email);
  var phone = normalizePhone_(payload.phone);

  if (!SLUG_REGEX.test(slug)) {
    return { ok: false, error: 'Invalid team handle.' };
  }
  if (fullName.length < 2 || fullName.length > 100) {
    return { ok: false, field: 'inv-fullName', error: 'Enter teammate Full Name (at least 2 characters).' };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, field: 'inv-email', error: 'Enter a valid teammate Email ID.' };
  }
  if (!PHONE_REGEX.test(phone)) {
    return { ok: false, field: 'inv-phone', error: 'Enter a valid 10-digit teammate mobile number.' };
  }

  var ss = getSpreadsheet_();
  var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
  var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);

  var groupRecord = getGroupRecordBySlug_(groupsSheet, slug);
  if (!groupRecord) {
    return { ok: false, error: 'Team "@' + slug + '" not found.' };
  }

  var members = getMembersForSlug_(membersSheet, slug);
  if (members.length >= MAX_TEAM_SIZE || groupRecord.status === GROUP_STATUS.READY) {
    return { ok: false, error: 'This team already has 3/3 members and is locked.' };
  }
  if (emailExistsGlobally_(groupsSheet, membersSheet, email)) {
    return { ok: false, field: 'inv-email', error: 'This email (' + email + ') is already registered in an OUT Smart team.' };
  }

  var baseUrl = buildInviteUrl_(slug);
  var sep = baseUrl.indexOf('?') === -1 ? '?' : '&';
  var personalUrl = baseUrl + sep +
    'pname=' + encodeURIComponent(fullName) +
    '&pemail=' + encodeURIComponent(email) +
    '&pphone=' + encodeURIComponent(phone);

  var smsMsg = 'Hi ' + fullName + ', join team "' + groupRecord.groupName + '" (' + groupRecord.primaryCollege + ') for ' + PROGRAM_NAME + '. Verify OTP & join: ' + personalUrl;
  var smsRes = dispatchRawSms_(phone, smsMsg);

  var emailSent = false;
  var emailNotice = '';
  try {
    MailApp.sendEmail({
      to: email,
      subject: 'Team Invite: Join "' + groupRecord.groupName + '" — ' + PROGRAM_NAME,
      body: [
        'Hi ' + fullName + ',',
        '',
        'You have been invited by your Team Captain to join "' + groupRecord.groupName + '" (@' + slug + ') from ' + groupRecord.primaryCollege + ' for ' + PROGRAM_NAME + '.',
        '',
        'Click the link below to verify your mobile number via OTP and complete your registration (same-college UG students only):',
        personalUrl,
        '',
        'Important: Phase I Written Qualifier is on 31st January (11:30 AM - 1:30 PM IST).',
        '',
        '— OUT Smart Organizing Team (Quiz by NEXT IAS)'
      ].join('\n')
    });
    emailSent = true;
  } catch (mailErr) {
    emailNotice = String(mailErr.message || mailErr);
    Logger.log('Invite MailApp error: ' + emailNotice);
  }

  var waText = 'Hi ' + fullName + '! Join my ' + PROGRAM_NAME + ' quiz team "' + groupRecord.groupName + '" (' + groupRecord.primaryCollege + '). Click to verify your mobile OTP & join: ' + personalUrl;
  var waHref = 'https://wa.me/91' + phone + '?text=' + encodeURIComponent(waText);

  return {
    ok: true,
    personalInviteUrl: personalUrl,
    waHref: waHref,
    smsSent: smsRes.sent,
    smsStatus: smsRes.sent ? 'SMS Sent' : (smsRes.errorMessage ? ('SMS: ' + smsRes.errorMessage) : 'SMS Logged (Demo Mode)'),
    emailSent: emailSent,
    emailStatus: emailSent ? 'Email Sent' : ('Email Logged' + (emailNotice ? ' (' + emailNotice + ')' : '')),
    message: 'Invite prepared for ' + fullName + ' (' + email + ' / +91-' + phone + ').'
  };
}

function dispatchOtp_(phone, email, otp, purpose) {
  var msgText = String(SMS_OTP_TEMPLATE || 'Your OTP for OUTSMART - Quiz by NEXT IAS is {OTP}.')
    .replace(/\{OTP\}/g, otp)
    .replace(/\{#var#\}/g, otp);

  var smsRes = dispatchRawSms_(phone, msgText);
  if (smsRes.sent || smsRes.channel === 'mobizotech_error') {
    return smsRes;
  }

  if (email) {
    try {
      MailApp.sendEmail(
        email,
        'OUTSMART — Your Verification OTP: ' + otp,
        'Your 6-digit OTP for ' + PROGRAM_NAME + ' (' + purpose + ') is: ' + otp + '\nValid for 10 minutes.'
      );
      return { sent: false, channel: 'email_fallback' };
    } catch (mailErr) {
      Logger.log('MailApp OTP fallback skipped: ' + mailErr);
    }
  }

  Logger.log('OTP (' + purpose + ') for ' + phone + ': ' + otp);
  return { sent: false, channel: 'demo' };
}

function verifyPhoneProof_(phone, otpToken, sessionToken) {
  var cache = CacheService.getScriptCache();
  if (otpToken) {
    var verifiedPhone = cache.get('REG_VERIFIED_' + String(otpToken).trim());
    if (verifiedPhone && verifiedPhone === phone) {
      return { ok: true };
    }
  }
  if (sessionToken) {
    var session = getSession_(sessionToken);
    if (session && session.phone === phone) {
      return { ok: true };
    }
  }
  return { ok: false, error: 'Please verify your 10-digit mobile number with OTP before submitting.' };
}

function consumePhoneOtpToken_(otpToken) {
  if (otpToken) {
    CacheService.getScriptCache().remove('REG_VERIFIED_' + String(otpToken).trim());
  }
}

function getSession_(sessionToken) {
  if (!sessionToken) return null;
  var raw = CacheService.getScriptCache().get('SESSION_' + String(sessionToken).trim());
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function buildStudentDashboardData_(email) {
  var ss = getSpreadsheet_();
  var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  var me = findMemberByEmail_(membersSheet, email);
  if (!me) return null;

  var team = me.slug ? getGroupDetails(me.slug) : null;
  if (team && !team.found) team = null;

  var teammates = [];
  if (me.slug) {
    var rawMembers = getMembersForSlug_(membersSheet, me.slug);
    teammates = rawMembers.map(function (m) {
      return {
        role: m.role,
        fullName: m.fullName,
        email: m.email,
        college: m.college,
        course: m.course || '',
        stream: m.stream,
        year: m.year,
        isMe: m.email === me.email
      };
    });
  }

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
    team: team,
    teammates: teammates
  };
}

function findMemberByIdentifier_(rawIdentifier) {
  var val = String(rawIdentifier || '').trim();
  if (!val) return null;
  var ss = getSpreadsheet_();
  var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);

  if (val.indexOf('@') !== -1) {
    return findMemberByEmail_(membersSheet, normalizeEmail_(val));
  }

  var phone = normalizePhone_(val);
  if (!PHONE_REGEX.test(phone)) return null;

  var lastRow = membersSheet.getLastRow();
  if (lastRow < 2) return null;
  var rows = membersSheet.getRange(2, 1, lastRow - 1, MEMBERS_HEADERS.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (normalizePhone_(rows[i][4]) === phone) {
      return rowToMemberRecord_(rows[i], i + 2);
    }
  }
  return null;
}

function findMemberByEmail_(membersSheet, targetEmail) {
  var lastRow = membersSheet.getLastRow();
  if (lastRow < 2) return null;
  var rows = membersSheet.getRange(2, 1, lastRow - 1, MEMBERS_HEADERS.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (normalizeEmail_(rows[i][3]) === targetEmail) {
      return rowToMemberRecord_(rows[i], i + 2);
    }
  }
  return null;
}

function rowToMemberRecord_(row, rowIndex) {
  return {
    rowIndex: rowIndex,
    slug: normalizeSlug_(row[0]),
    role: String(row[1] || '').trim(),
    fullName: String(row[2] || '').trim(),
    email: normalizeEmail_(row[3]),
    phone: normalizePhone_(row[4]),
    college: String(row[5] || '').trim(),
    stream: String(row[6] || '').trim(),
    year: String(row[7] || '').trim(),
    joinedAt: formatCellDate_(row[8]),
    course: String(row[9] || '').trim()
  };
}

function detachMemberFromTeam_(groupsSheet, membersSheet, memberRecord) {
  var oldSlug = memberRecord.slug;
  var wasCaptain = memberRecord.role === MEMBER_ROLES.CAPTAIN;
  membersSheet.deleteRow(memberRecord.rowIndex);
  reconcileGroupAfterMemberDeparture_(groupsSheet, membersSheet, oldSlug, wasCaptain);
}

function detachMemberKeepProfile_(groupsSheet, membersSheet, memberRecord) {
  var oldSlug = memberRecord.slug;
  var wasCaptain = memberRecord.role === MEMBER_ROLES.CAPTAIN;
  membersSheet.getRange(memberRecord.rowIndex, 1).setValue('');
  membersSheet.getRange(memberRecord.rowIndex, 2).setValue('Unassigned');
  reconcileGroupAfterMemberDeparture_(groupsSheet, membersSheet, oldSlug, wasCaptain);
}

function reconcileGroupAfterMemberDeparture_(groupsSheet, membersSheet, oldSlug, wasCaptain) {
  if (!oldSlug) return;
  var oldGroupRow = findGroupRowBySlug_(groupsSheet, oldSlug);
  if (oldGroupRow === -1) return;

  var remaining = getMembersForSlug_(membersSheet, oldSlug);
  if (remaining.length === 0) {
    groupsSheet.deleteRow(oldGroupRow);
    return;
  }

  groupsSheet.getRange(oldGroupRow, 4).setValue(GROUP_STATUS.INCOMPLETE);
  groupsSheet.getRange(oldGroupRow, 5).setValue(remaining.length);
  groupsSheet.getRange(oldGroupRow, 8).setValue('');

  if (wasCaptain) {
    var promoted = findMemberByEmail_(membersSheet, remaining[0].email);
    if (promoted) {
      membersSheet.getRange(promoted.rowIndex, 2).setValue(MEMBER_ROLES.CAPTAIN);
      groupsSheet.getRange(oldGroupRow, 6).setValue(promoted.email);
    }
  }
}

function maskPhone_(phone) {
  var p = String(phone || '');
  if (p.length < 4) return p;
  return '******' + p.slice(-4);
}

function maskEmail_(email) {
  var parts = String(email || '').split('@');
  if (parts.length !== 2) return email;
  var local = parts[0];
  var visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return visible + '***@' + parts[1];
}

// ============================================================================
// ADMIN DASHBOARD RPCs (TOP 25 SHORTLISTING & GROUP A-E ASSIGNMENT)
// ============================================================================

function verifyAdminPasscode(rawPasscode) {
  ensureSheetsReady_();
  var code = String(rawPasscode || '').trim();
  if (!code || code !== ADMIN_PASSCODE) {
    return { ok: false, error: 'Invalid Admin passcode.' };
  }
  var adminToken = Utilities.getUuid();
  CacheService.getScriptCache().put('ADMIN_SESSION_' + adminToken, '1', SESSION_TTL_SECONDS);
  return {
    ok: true,
    adminToken: adminToken,
    dashboard: buildAdminDashboardData_()
  };
}

function getAdminDashboard(adminToken) {
  ensureSheetsReady_();
  if (!isValidAdminSession_(adminToken)) {
    return { ok: false, authError: true, error: 'Admin session expired. Please sign in again.' };
  }
  return { ok: true, dashboard: buildAdminDashboardData_() };
}

function adminUpdateTeamPhase(adminToken, rawSlug, updates) {
  ensureSheetsReady_();
  if (!isValidAdminSession_(adminToken)) {
    return { ok: false, authError: true, error: 'Admin session expired. Please sign in again.' };
  }
  var slug = normalizeSlug_(rawSlug);
  if (!SLUG_REGEX.test(slug)) {
    return { ok: false, error: 'Invalid team handle.' };
  }

  var stage = updates && updates.competitionStage ? String(updates.competitionStage).trim() : '';
  var p2Group = updates && updates.phase2Group !== undefined ? String(updates.phase2Group).trim().toUpperCase() : undefined;
  var score = updates && updates.phase1Score !== undefined ? updates.phase1Score : undefined;

  if (stage && COMPETITION_STAGES.indexOf(stage) === -1) {
    return { ok: false, error: 'Invalid competition stage.' };
  }
  if (p2Group !== undefined && p2Group !== '' && PHASE_2_GROUPS.indexOf(p2Group) === -1) {
    return { ok: false, error: 'Phase II group must be A, B, C, D, E, or blank.' };
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(LOCK_WAIT_MS);
  } catch (e) {
    return { ok: false, error: 'Server is busy. Please try again.' };
  }

  try {
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var lastRow = groupsSheet.getLastRow();
    if (lastRow < 2) return { ok: false, error: 'No teams registered yet.' };

    var gRow = findGroupRowBySlug_(groupsSheet, slug);
    if (gRow === -1) return { ok: false, error: 'Team not found.' };

    var allRows = groupsSheet.getRange(2, 1, lastRow - 1, GROUPS_HEADERS.length).getValues();
    var targetIndex = gRow - 2;

    var nextStage = stage || String(allRows[targetIndex][9] || 'Registered').trim();
    var nextGroup = p2Group !== undefined ? p2Group : String(allRows[targetIndex][10] || '').trim().toUpperCase();

    if (nextGroup && (nextStage === 'Registered' || nextStage === 'Shortlisted for Phase II')) {
      nextStage = 'Assigned Group A-E';
    }
    if (nextStage === 'Registered') {
      nextGroup = '';
    }

    var shortlistedCount = 0;
    var groupCount = 0;
    for (var i = 0; i < allRows.length; i++) {
      var rowSlug = normalizeSlug_(allRows[i][0]);
      var rStage = rowSlug === slug ? nextStage : String(allRows[i][9] || 'Registered').trim();
      var rGroup = rowSlug === slug ? nextGroup : String(allRows[i][10] || '').trim().toUpperCase();
      if (rStage !== 'Registered') shortlistedCount++;
      if (nextGroup && rGroup === nextGroup) groupCount++;
    }

    if (nextStage !== 'Registered' && shortlistedCount > MAX_PHASE_2_TEAMS) {
      return { ok: false, error: 'Phase II shortlist limit reached (max ' + MAX_PHASE_2_TEAMS + ' teams).' };
    }
    if (nextGroup && groupCount > MAX_TEAMS_PER_GROUP) {
      return { ok: false, error: 'Group ' + nextGroup + ' already has ' + MAX_TEAMS_PER_GROUP + ' teams (max 5 per group).' };
    }

    groupsSheet.getRange(gRow, 10).setValue(nextStage);
    groupsSheet.getRange(gRow, 11).setValue(nextGroup);
    if (score !== undefined) {
      var cleanScore = score === '' || score === null ? '' : Number(score);
      groupsSheet.getRange(gRow, 12).setValue(isNaN(cleanScore) ? '' : cleanScore);
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  return { ok: true, message: 'Updated team "@' + slug + '".', dashboard: buildAdminDashboardData_() };
}

function adminShortlistTop25AndAssign(adminToken, actionMode) {
  ensureSheetsReady_();
  if (!isValidAdminSession_(adminToken)) {
    return { ok: false, authError: true, error: 'Admin session expired. Please sign in again.' };
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(LOCK_WAIT_MS);
  } catch (e) {
    return { ok: false, error: 'Server is busy. Please try again.' };
  }

  try {
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var lastRow = groupsSheet.getLastRow();
    if (lastRow < 2) return { ok: false, error: 'No teams registered.' };

    var rows = groupsSheet.getRange(2, 1, lastRow - 1, GROUPS_HEADERS.length).getValues();
    if (actionMode === 'shortlist_top25') {
      var readyIndices = [];
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][3] || '').trim() === GROUP_STATUS.READY) {
          readyIndices.push({
            idx: i,
            score: Number(rows[i][11] || 0),
            completedAt: String(rows[i][7] || rows[i][6] || '')
          });
        }
      }
      readyIndices.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return a.completedAt.localeCompare(b.completedAt);
      });
      var topSet = {};
      for (var j = 0; j < Math.min(MAX_PHASE_2_TEAMS, readyIndices.length); j++) {
        topSet[readyIndices[j].idx] = true;
      }
      for (var r = 0; r < rows.length; r++) {
        if (topSet[r]) {
          var curStage = String(rows[r][9] || 'Registered').trim();
          if (curStage === 'Registered') {
            groupsSheet.getRange(r + 2, 10).setValue('Shortlisted for Phase II');
          }
        }
      }
    } else if (actionMode === 'assign_groups') {
      var shortlistedRows = [];
      for (var k = 0; k < rows.length; k++) {
        var st = String(rows[k][9] || 'Registered').trim();
        if (st !== 'Registered') {
          shortlistedRows.push({ idx: k, score: Number(rows[k][11] || 0) });
        }
      }
      shortlistedRows.sort(function (a, b) { return b.score - a.score; });
      for (var m = 0; m < Math.min(MAX_PHASE_2_TEAMS, shortlistedRows.length); m++) {
        var targetGroup = PHASE_2_GROUPS[m % PHASE_2_GROUPS.length];
        var rowNum = shortlistedRows[m].idx + 2;
        groupsSheet.getRange(rowNum, 10).setValue('Assigned Group A-E');
        groupsSheet.getRange(rowNum, 11).setValue(targetGroup);
      }
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    message: actionMode === 'shortlist_top25'
      ? 'Shortlisted up to Top 25 READY teams for Phase II!'
      : 'Assigned shortlisted teams into Groups A–E (max 5 per group)!',
    dashboard: buildAdminDashboardData_()
  };
}

function isValidAdminSession_(adminToken) {
  if (!adminToken) return false;
  return CacheService.getScriptCache().get('ADMIN_SESSION_' + String(adminToken).trim()) === '1';
}

function buildAdminDashboardData_() {
  var ss = getSpreadsheet_();
  var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
  var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  var lastRow = groupsSheet.getLastRow();
  var teams = [];
  var groupCounts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  var readyCount = 0;
  var shortlistedCount = 0;
  var finalistCount = 0;
  var totalParticipants = 0;
  var collegeSet = {};

  if (lastRow >= 2) {
    var rows = groupsSheet.getRange(2, 1, lastRow - 1, GROUPS_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var slug = normalizeSlug_(rows[i][0]);
      if (!slug) continue;
      var status = String(rows[i][3] || '').trim();
      var collegeName = String(rows[i][2] || '').trim();
      var stage = String(rows[i][9] || 'Registered').trim() || 'Registered';
      var p2Group = String(rows[i][10] || '').trim().toUpperCase();
      var score = rows[i][11] !== '' && rows[i][11] !== null ? Number(rows[i][11]) : '';
      var members = getMembersForSlug_(membersSheet, slug);

      if (status === GROUP_STATUS.READY) readyCount++;
      if (stage !== 'Registered') shortlistedCount++;
      if (stage === 'Finalist' || stage === 'Winner') finalistCount++;
      if (p2Group && groupCounts.hasOwnProperty(p2Group)) groupCounts[p2Group]++;
      if (collegeName) collegeSet[collegeName.toLowerCase()] = true;
      totalParticipants += members.length;

      teams.push({
        slug: slug,
        groupName: String(rows[i][1] || '').trim(),
        primaryCollege: collegeName,
        status: status,
        memberCount: members.length,
        captainEmail: normalizeEmail_(rows[i][5]),
        createdAt: formatCellDate_(rows[i][6]),
        completedAt: formatCellDate_(rows[i][7]),
        competitionStage: stage,
        phase2Group: p2Group,
        phase1Score: score,
        members: members.map(function (m) {
          return {
            role: m.role,
            fullName: m.fullName,
            email: m.email,
            phone: m.phone,
            college: m.college,
            course: m.course || '',
            stream: m.stream,
            year: m.year
          };
        })
      });
    }
  }

  return {
    stats: {
      totalTeams: teams.length,
      readyTeams: readyCount,
      totalParticipants: totalParticipants,
      uniqueColleges: Object.keys(collegeSet).length,
      shortlistedCount: shortlistedCount,
      maxShortlist: MAX_PHASE_2_TEAMS,
      finalistCount: finalistCount,
      groupCounts: groupCounts
    },
    teams: teams
  };
}

// ============================================================================
// ZOHO CRM WEBHOOK INTEGRATION
// ============================================================================

/**
 * Sends POST JSON payload to ZOHO_WEBHOOK_URL when a team reaches 3/3 READY.
 */
function sendZohoReadyWebhook_(groupData, membersList) {
  var url = String(ZOHO_WEBHOOK_URL || '').trim();
  if (!url || url.indexOf('YOUR_') !== -1) {
    return {
      ok: false,
      statusLabel: 'SKIPPED (Webhook Not Configured)'
    };
  }

  var payload = {
    lead_source: 'OUTSMART Quiz',
    program: PROGRAM_NAME,
    event_type: 'TEAM_READY',
    group_slug: groupData.slug,
    group_name: groupData.groupName,
    primary_college: groupData.primaryCollege,
    status: GROUP_STATUS.READY,
    member_count: MAX_TEAM_SIZE,
    captain_email: groupData.captainEmail,
    created_at: groupData.createdAt,
    completed_at: groupData.completedAt,
    invite_url: buildInviteUrl_(groupData.slug),
    members: membersList.map(function (m) {
      return {
        role: m.role,
        full_name: m.fullName,
        email: m.email,
        phone: m.phone,
        college: m.college,
        stream: m.stream,
        year: m.year,
        joined_at: m.joinedAt
      };
    })
  };

  try {
    var response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    var code = response.getResponseCode();
    if (code >= 200 && code < 300) {
      return { ok: true, statusLabel: 'SYNCED (' + code + ')' };
    }
    return { ok: false, statusLabel: 'FAILED (HTTP ' + code + ')' };
  } catch (err) {
    return { ok: false, statusLabel: 'FAILED (' + String(err.message || err).slice(0, 60) + ')' };
  }
}

/**
 * Updates CRM Synced column for a group safely by slug lookup.
 */
function updateGroupCrmStatus_(slug, statusLabel) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(5000);
    var ss = getSpreadsheet_();
    var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
    var rowIndex = findGroupRowBySlug_(groupsSheet, slug);
    if (rowIndex !== -1) {
      groupsSheet.getRange(rowIndex, 9).setValue(statusLabel);
      SpreadsheetApp.flush();
    }
  } catch (err) {
    // Non-fatal: registration already persisted
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

/**
 * Admin helper (callable from Sheet menu or time-driven trigger) to retry
 * Zoho CRM sync for any READY teams not yet marked SYNCED.
 */
function retryPendingZohoSyncs() {
  ensureSheetsReady_();
  var ss = getSpreadsheet_();
  var groupsSheet = ss.getSheetByName(SHEET_NAMES.GROUPS);
  var membersSheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  var lastRow = groupsSheet.getLastRow();
  if (lastRow < 2) return 0;

  var rows = groupsSheet.getRange(2, 1, lastRow - 1, GROUPS_HEADERS.length).getValues();
  var retried = 0;

  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var slug = normalizeSlug_(row[0]);
    var status = String(row[3] || '').trim();
    var crmSynced = String(row[8] || '').trim();

    if (status === GROUP_STATUS.READY && crmSynced.indexOf('SYNCED') !== 0) {
      var members = getMembersForSlug_(membersSheet, slug);
      var groupData = {
        slug: slug,
        groupName: String(row[1] || '').trim(),
        primaryCollege: String(row[2] || '').trim(),
        status: status,
        memberCount: Number(row[4] || members.length),
        captainEmail: normalizeEmail_(row[5]),
        createdAt: String(row[6] || ''),
        completedAt: String(row[7] || '')
      };
      var res = sendZohoReadyWebhook_(groupData, members);
      groupsSheet.getRange(i + 2, 9).setValue(res.statusLabel);
      retried++;
    }
  }

  SpreadsheetApp.flush();
  return retried;
}

// ============================================================================
// VALIDATION & SHEET HELPERS
// ============================================================================

function validateMemberPayload_(payload) {
  var fullName = sanitizeText_(payload.fullName);
  var email = normalizeEmail_(payload.email);
  var phone = normalizePhone_(payload.phone);
  var college = sanitizeText_(payload.college);
  var course = sanitizeText_(payload.course);
  var stream = sanitizeText_(payload.stream);
  var year = sanitizeText_(payload.year);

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
  if (ALLOWED_STREAMS.indexOf(stream) === -1) {
    return { ok: false, field: 'stream', error: 'Please select a valid Stream from the dropdown.' };
  }
  if (ALLOWED_YEARS.indexOf(year) === -1) {
    return { ok: false, field: 'year', error: 'Please select a valid Year of study from the dropdown.' };
  }

  return {
    ok: true,
    data: {
      fullName: fullName,
      email: email,
      phone: phone,
      college: college,
      course: course,
      stream: stream,
      year: year
    }
  };
}

function normalizeCollege_(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeText_(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalizeSlug_(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeEmail_(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizePhone_(value) {
  var digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.indexOf('91') === 0) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.indexOf('0') === 0) {
    digits = digits.slice(1);
  }
  return digits;
}

function nowIstString_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HH:mm:ss') + ' IST';
}

function getAppUrl_() {
  if (APP_URL_OVERRIDE && String(APP_URL_OVERRIDE).trim()) {
    return String(APP_URL_OVERRIDE).trim().replace(/\/$/, '');
  }
  try {
    var svcUrl = ScriptApp.getService().getUrl();
    return svcUrl ? svcUrl.replace(/\/$/, '') : '';
  } catch (err) {
    return '';
  }
}

function buildInviteUrl_(slug) {
  var base = getAppUrl_();
  if (!base) {
    return '?join=' + encodeURIComponent(slug);
  }
  var sep = base.indexOf('?') === -1 ? '?' : '&';
  return base + sep + 'join=' + encodeURIComponent(slug);
}

function getSpreadsheet_() {
  if (SPREADSHEET_ID && String(SPREADSHEET_ID).trim()) {
    return SpreadsheetApp.openById(String(SPREADSHEET_ID).trim());
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) {
    throw new Error('No bound Spreadsheet found. Set SPREADSHEET_ID in Code.gs.');
  }
  return active;
}

function ensureSheetsReady_() {
  var ss = getSpreadsheet_();
  if (
    !ss.getSheetByName(SHEET_NAMES.GROUPS) ||
    !ss.getSheetByName(SHEET_NAMES.MEMBERS) ||
    !ss.getSheetByName(SHEET_NAMES.COLLEGES)
  ) {
    setupSheets();
  }
}

function ensureTabWithHeaders_(ss, name, headers, headerBg) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setValues([headers]);
    headerRange.setFontWeight('bold');
    headerRange.setBackground(headerBg || '#0B3C6D');
    headerRange.setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, headers.length);
  } else if (sheet.getLastColumn() < headers.length) {
    var startCol = sheet.getLastColumn() + 1;
    var missing = headers.slice(startCol - 1);
    var addRange = sheet.getRange(1, startCol, 1, missing.length);
    addRange.setValues([missing]);
    addRange.setFontWeight('bold');
    addRange.setBackground(headerBg || '#0B3C6D');
    addRange.setFontColor('#FFFFFF');
  }
  return sheet;
}

function findGroupRowBySlug_(groupsSheet, slug) {
  var lastRow = groupsSheet.getLastRow();
  if (lastRow < 2) return -1;
  var slugs = groupsSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < slugs.length; i++) {
    if (normalizeSlug_(slugs[i][0]) === slug) {
      return i + 2;
    }
  }
  return -1;
}

function getGroupRecordBySlug_(groupsSheet, slug) {
  var rowIndex = findGroupRowBySlug_(groupsSheet, slug);
  if (rowIndex === -1) return null;
  var row = groupsSheet.getRange(rowIndex, 1, 1, GROUPS_HEADERS.length).getValues()[0];
  return {
    rowIndex: rowIndex,
    slug: normalizeSlug_(row[0]),
    groupName: String(row[1] || '').trim(),
    primaryCollege: String(row[2] || '').trim(),
    status: String(row[3] || '').trim(),
    memberCount: Number(row[4] || 0),
    captainEmail: normalizeEmail_(row[5]),
    createdAt: formatCellDate_(row[6]),
    completedAt: formatCellDate_(row[7]),
    crmSynced: String(row[8] || '').trim(),
    competitionStage: String(row[9] || 'Registered').trim() || 'Registered',
    phase2Group: String(row[10] || '').trim().toUpperCase(),
    phase1Score: row[11] !== '' && row[11] !== null ? Number(row[11]) : ''
  };
}

function getMembersForSlug_(membersSheet, slug) {
  var lastRow = membersSheet.getLastRow();
  if (lastRow < 2) return [];
  var rows = membersSheet.getRange(2, 1, lastRow - 1, MEMBERS_HEADERS.length).getValues();
  var result = [];
  for (var i = 0; i < rows.length; i++) {
    if (normalizeSlug_(rows[i][0]) === slug) {
      result.push({
        slug: slug,
        role: String(rows[i][1] || '').trim(),
        fullName: String(rows[i][2] || '').trim(),
        email: normalizeEmail_(rows[i][3]),
        phone: String(rows[i][4] || '').trim(),
        college: String(rows[i][5] || '').trim(),
        stream: String(rows[i][6] || '').trim(),
        year: String(rows[i][7] || '').trim(),
        joinedAt: formatCellDate_(rows[i][8]),
        course: String(rows[i][9] || '').trim()
      });
    }
  }
  return result;
}

function emailExistsGlobally_(groupsSheet, membersSheet, targetEmail) {
  var mLastRow = membersSheet.getLastRow();
  if (mLastRow >= 2) {
    var mRows = membersSheet.getRange(2, 1, mLastRow - 1, 4).getValues();
    for (var i = 0; i < mRows.length; i++) {
      var mSlug = normalizeSlug_(mRows[i][0]);
      if (mSlug && normalizeEmail_(mRows[i][3]) === targetEmail) {
        return true;
      }
    }
  }

  var gLastRow = groupsSheet.getLastRow();
  if (gLastRow >= 2) {
    var cEmails = groupsSheet.getRange(2, 6, gLastRow - 1, 1).getValues();
    for (var j = 0; j < cEmails.length; j++) {
      if (normalizeEmail_(cEmails[j][0]) === targetEmail) {
        return true;
      }
    }
  }

  return false;
}

function formatCellDate_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]') {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd HH:mm:ss') + ' IST';
  }
  return String(val).trim();
}
