import { env } from "cloudflare:workers";
import {
	ALLOWED_STREAMS,
	ALLOWED_YEARS,
	COMMON_COURSES,
	COMPETITION_STAGES,
	EMAIL_REGEX,
	MAX_PHASE_2_TEAMS,
	MAX_TEAMS_PER_GROUP,
	MAX_TEAM_SIZE,
	OTP_TTL_SECONDS,
	PHASE_2_GROUPS,
	PHONE_REGEX,
	SCHEMA_STATEMENTS,
	SESSION_TTL_SECONDS,
	SLUG_REGEX,
	STARTER_COLLEGES,
	VERIFIED_PHONE_TTL_SECONDS,
} from "./constants.ts";
import { INDEX_HTML, SCRIPTS_HTML, STYLES_HTML } from "./generated-ui.ts";

interface GroupRow {
	slug: string;
	group_name: string;
	primary_college: string;
	status: string;
	member_count: number;
	captain_email: string;
	created_at: string;
	completed_at: string;
	crm_synced: string;
	competition_stage: string;
	phase2_group: string;
	phase1_score: number | null;
}

interface MemberRow {
	email: string;
	group_slug: string;
	role: string;
	full_name: string;
	phone: string;
	college: string;
	course: string;
	stream: string;
	year: string;
	joined_at: string;
}

function logEvent(level: "info" | "error", event: string, detail: Record<string, unknown> = {}): void {
	const line = JSON.stringify({ level, event, ts: new Date().toISOString(), ...detail });
	if (level === "error") console.error(line);
	else console.log(line);
}

function sanitizeText(v: unknown): string {
	return String(v || "").replace(/\s+/g, " ").trim();
}

function normalizeSlug(v: unknown): string {
	return String(v || "").trim().toLowerCase();
}

function normalizeEmail(v: unknown): string {
	return String(v || "").trim().toLowerCase();
}

function normalizePhone(v: unknown): string {
	let digits = String(v || "").replace(/\D/g, "");
	if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
	else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
	return digits;
}

function normalizeCollege(v: unknown): string {
	return String(v || "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

function nowIstString(): string {
	return new Date().toLocaleString("sv-SE", { timeZone: "Asia/Kolkata" }) + " IST";
}

function generateSixDigitOtp(): string {
	const arr = new Uint32Array(1);
	crypto.getRandomValues(arr);
	return String(100000 + (arr[0] % 900000));
}

async function timingSafeStringEqual(a: string, b: string): Promise<boolean> {
	const enc = new TextEncoder();
	const [hashA, hashB] = await Promise.all([
		crypto.subtle.digest("SHA-256", enc.encode(a)),
		crypto.subtle.digest("SHA-256", enc.encode(b)),
	]);
	return crypto.subtle.timingSafeEqual(hashA, hashB);
}

function getDemoMode(): boolean {
	return String(env.OTP_DEMO_MODE || "true").toLowerCase() !== "false";
}

function getAdminPasscode(): string {
	return String(env.ADMIN_PASSCODE || "OUTSMART-ADMIN-2027").trim();
}

async function ensureSchema(): Promise<void> {
	const existing = await env.DB.prepare(
		"SELECT name FROM sqlite_master WHERE type='table' AND name='groups'",
	).first<{ name: string }>();

	if (!existing) {
		await env.DB.batch(SCHEMA_STATEMENTS.map((sql) => env.DB.prepare(sql)));
	}

	const countRow = await env.DB.prepare("SELECT COUNT(*) AS cnt FROM colleges").first<{ cnt: number }>();
	if (!countRow || countRow.cnt === 0) {
		const inserts = STARTER_COLLEGES.map((c) =>
			env.DB.prepare("INSERT OR IGNORE INTO colleges (name, city) VALUES (?, ?)").bind(c.name, c.city),
		);
		await env.DB.batch(inserts);
	}
}

async function getCollegesList(): Promise<Array<{ name: string; city: string }>> {
	const rows = await env.DB.prepare("SELECT name, city FROM colleges ORDER BY name ASC").all<{
		name: string;
		city: string;
	}>();
	const dbList = rows.results || [];
	const seen = new Set(dbList.map((c) => c.name.toLowerCase()));
	const merged = [...dbList];
	for (const c of STARTER_COLLEGES) {
		if (!seen.has(c.name.toLowerCase())) {
			seen.add(c.name.toLowerCase());
			merged.push(c);
		}
	}
	return merged;
}

function validateMemberPayload(payload: Record<string, unknown>) {
	const fullName = sanitizeText(payload.fullName);
	const email = normalizeEmail(payload.email);
	const phone = normalizePhone(payload.phone);
	const college = sanitizeText(payload.college);
	const course = sanitizeText(payload.course);
	const stream = sanitizeText(payload.stream);
	const year = sanitizeText(payload.year);

	if (fullName.length < 2 || fullName.length > 100) {
		return { ok: false as const, field: "fullName", error: "Full Name must be between 2 and 100 characters." };
	}
	if (!EMAIL_REGEX.test(email)) {
		return { ok: false as const, field: "email", error: "Please enter a valid Email ID." };
	}
	if (!PHONE_REGEX.test(phone)) {
		return { ok: false as const, field: "phone", error: "Please enter a valid 10-digit mobile number." };
	}
	if (college.length < 2 || college.length > 150) {
		return { ok: false as const, field: "college", error: "Please enter or select your College / University." };
	}
	if (course.length < 2 || course.length > 100) {
		return {
			ok: false as const,
			field: "course",
			error: "Please select or enter your Course / Degree (e.g. B.A. (Hons), B.Tech, B.Com).",
		};
	}
	if (!ALLOWED_STREAMS.includes(stream as (typeof ALLOWED_STREAMS)[number])) {
		return { ok: false as const, field: "stream", error: "Please select a valid Stream from the dropdown." };
	}
	if (!ALLOWED_YEARS.includes(year as (typeof ALLOWED_YEARS)[number])) {
		return { ok: false as const, field: "year", error: "Please select a valid Year of study from the dropdown." };
	}
	return {
		ok: true as const,
		data: { fullName, email, phone, college, course, stream, year },
	};
}

async function getSession(sessionToken: unknown): Promise<{ email: string; phone: string } | null> {
	if (!sessionToken) return null;
	const raw = await env.KV.get("SESSION_" + String(sessionToken).trim());
	if (!raw) return null;
	try {
		return JSON.parse(raw) as { email: string; phone: string };
	} catch {
		return null;
	}
}

async function isValidAdminSession(adminToken: unknown): Promise<boolean> {
	if (!adminToken) return false;
	const val = await env.KV.get("ADMIN_SESSION_" + String(adminToken).trim());
	return val === "1";
}

async function verifyPhoneProof(
	phone: string,
	otpToken: unknown,
	sessionToken: unknown,
): Promise<{ ok: boolean; error?: string }> {
	if (otpToken) {
		const verifiedPhone = await env.KV.get("REG_VERIFIED_" + String(otpToken).trim());
		if (verifiedPhone && verifiedPhone === phone) {
			return { ok: true };
		}
	}
	if (sessionToken) {
		const sess = await getSession(sessionToken);
		if (sess && sess.phone === phone) {
			return { ok: true };
		}
	}
	return { ok: false, error: "Please verify your 10-digit mobile number with OTP before submitting." };
}

async function dispatchRawSms(
	phone: string,
	msgText: string,
	purpose: string,
): Promise<{ sent: boolean; channel: string; errorMessage?: string; msgid?: string }> {
	const apiKey = String(env.SMS_API_KEY || "").trim();
	const senderId = String(env.SMS_SENDER_ID || "").trim();
	const apiUrl = String(env.SMS_API_URL || "").trim();

	if (!apiUrl || !apiKey || !senderId) {
		logEvent("info", "sms_demo_logged", { purpose, phoneMasked: "******" + phone.slice(-4) });
		return { sent: false, channel: "demo" };
	}

	const smsPayload: Record<string, string> = {
		apikey: apiKey,
		senderid: senderId,
		number: "91" + phone,
		message: msgText,
		format: "json",
	};
	if (String(env.SMS_PE_ID || "").trim()) smsPayload.pe_id = String(env.SMS_PE_ID).trim();
	if (String(env.SMS_TEMPLATE_ID || "").trim()) smsPayload.template_id = String(env.SMS_TEMPLATE_ID).trim();

	try {
		const resp = await fetch(apiUrl, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(smsPayload),
		});
		const rawBody = await resp.text();
		let parsed: Record<string, string> = {};
		try {
			parsed = JSON.parse(rawBody || "{}") as Record<string, string>;
		} catch {
			// non-json response
		}
		if (parsed && String(parsed.status || "").toUpperCase() === "OK") {
			logEvent("info", "sms_sent", { purpose, msgid: parsed.msgid || "" });
			return { sent: true, channel: "mobizotech_sms", msgid: parsed.msgid || "" };
		}
		const errMsg = (parsed.status ? parsed.status + ": " : "") + (parsed.message || `HTTP ${resp.status}`);
		logEvent("error", "sms_provider_error", { purpose, errMsg });
		return { sent: false, channel: "mobizotech_error", errorMessage: errMsg };
	} catch (err) {
		const errMsg = err instanceof Error ? err.message : String(err);
		logEvent("error", "sms_network_error", { purpose, errMsg });
		return { sent: false, channel: "mobizotech_error", errorMessage: errMsg };
	}
}

async function dispatchEmailViaResend(
	to: string,
	subject: string,
	textBody: string,
): Promise<{ sent: boolean; notice?: string }> {
	const emailKey = String(env.EMAIL_API_KEY || "").trim();
	if (!emailKey) {
		return { sent: false, notice: "Set EMAIL_API_KEY secret for live emails" };
	}
	try {
		const resp = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${emailKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				from: String(env.EMAIL_FROM || "OUT Smart <onboarding@resend.dev>"),
				to: [to],
				subject,
				text: textBody,
			}),
		});
		if (resp.ok) {
			return { sent: true };
		}
		const errTxt = await resp.text();
		return { sent: false, notice: `HTTP ${resp.status}: ${errTxt.slice(0, 120)}` };
	} catch (err) {
		return { sent: false, notice: err instanceof Error ? err.message : String(err) };
	}
}

async function fireZohoWebhook(group: GroupRow, members: MemberRow[], appUrl: string): Promise<void> {
	const url = String(env.ZOHO_WEBHOOK_URL || "").trim();
	if (!url || url.includes("YOUR_")) {
		await env.DB.prepare("UPDATE groups SET crm_synced = ? WHERE slug = ?")
			.bind("SKIPPED (Webhook Not Configured)", group.slug)
			.run();
		return;
	}

	const payload = {
		lead_source: "OUTSMART Quiz",
		program: env.PROGRAM_NAME,
		event_type: "TEAM_READY",
		group_slug: group.slug,
		group_name: group.group_name,
		primary_college: group.primary_college,
		status: "READY",
		member_count: MAX_TEAM_SIZE,
		captain_email: group.captain_email,
		created_at: group.created_at,
		completed_at: group.completed_at,
		invite_url: `${appUrl}?join=${encodeURIComponent(group.slug)}`,
		members: members.map((m) => ({
			role: m.role,
			full_name: m.full_name,
			email: m.email,
			phone: m.phone,
			college: m.college,
			course: m.course,
			stream: m.stream,
			year: m.year,
			joined_at: m.joined_at,
		})),
	};

	try {
		const resp = await fetch(url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(payload),
		});
		const label = resp.ok ? `SYNCED (HTTP ${resp.status})` : `FAILED (HTTP ${resp.status})`;
		await env.DB.prepare("UPDATE groups SET crm_synced = ? WHERE slug = ?").bind(label, group.slug).run();
	} catch (err) {
		logEvent("error", "zoho_webhook_failed", {
			slug: group.slug,
			err: err instanceof Error ? err.message : String(err),
		});
		await env.DB.prepare("UPDATE groups SET crm_synced = ? WHERE slug = ?").bind("FAILED (Network Error)", group.slug).run();
	}
}

async function checkSlugAvailability(rawSlug: unknown) {
	const slug = normalizeSlug(rawSlug);
	if (!slug) {
		return { valid: false, available: false, slug: "", message: "Enter a group handle (min 3 characters)." };
	}
	if (!SLUG_REGEX.test(slug)) {
		return {
			valid: false,
			available: false,
			slug,
			message: "Use 3–40 lowercase letters, numbers, hyphens (-), or underscores (_).",
		};
	}
	const existing = await env.DB.prepare("SELECT slug FROM groups WHERE slug = ?").bind(slug).first<{ slug: string }>();
	if (existing) {
		return { valid: true, available: false, slug, message: `Handle "@${slug}" is already taken. Choose another.` };
	}
	return { valid: true, available: true, slug, message: `Handle "@${slug}" is available!` };
}

async function getGroupDetails(rawSlug: unknown, appUrl: string) {
	const slug = normalizeSlug(rawSlug);
	if (!slug || !SLUG_REGEX.test(slug)) {
		return { found: false, slug: String(rawSlug || "").trim().toLowerCase(), error: "Invalid or malformed team handle." };
	}
	const group = await env.DB.prepare("SELECT * FROM groups WHERE slug = ?").bind(slug).first<GroupRow>();
	if (!group) {
		return { found: false, slug, error: `No team found with handle "@${slug}".` };
	}
	const membersRes = await env.DB.prepare("SELECT * FROM members WHERE group_slug = ? ORDER BY rowid ASC")
		.bind(slug)
		.all<MemberRow>();
	const members = membersRes.results || [];
	const actualCount = members.length;
	const effectiveStatus = actualCount >= MAX_TEAM_SIZE ? "READY" : "INCOMPLETE";

	return {
		found: true,
		slug: group.slug,
		groupName: group.group_name,
		primaryCollege: group.primary_college,
		status: effectiveStatus,
		memberCount: actualCount,
		maxTeamSize: MAX_TEAM_SIZE,
		isLocked: actualCount >= MAX_TEAM_SIZE,
		createdAt: group.created_at,
		completedAt: group.completed_at || "",
		competitionStage: group.competition_stage || "Registered",
		phase2Group: group.phase2_group || "",
		phase1Score: group.phase1_score !== null && group.phase1_score !== undefined ? group.phase1_score : "",
		inviteUrl: `${appUrl}?join=${encodeURIComponent(group.slug)}`,
		roster: members.map((m) => ({
			role: m.role,
			fullName: m.full_name,
			college: m.college,
			course: m.course || "",
			stream: m.stream,
			year: m.year,
			joinedAt: m.joined_at,
		})),
	};
}

async function emailExistsInTeam(email: string): Promise<boolean> {
	const mem = await env.DB.prepare("SELECT email, group_slug FROM members WHERE email = ?").bind(email).first<{
		email: string;
		group_slug: string;
	}>();
	if (mem && mem.group_slug) return true;
	const cap = await env.DB.prepare("SELECT slug FROM groups WHERE captain_email = ?").bind(email).first<{ slug: string }>();
	return Boolean(cap);
}

async function createGroupAndCaptain(payload: Record<string, unknown>, appUrl: string) {
	if (!payload || typeof payload !== "object") {
		return { ok: false, error: "Invalid registration payload." };
	}
	const groupName = sanitizeText(payload.groupName);
	const slug = normalizeSlug(payload.groupSlug);
	const validation = validateMemberPayload(payload);

	if (groupName.length < 2 || groupName.length > 80) {
		return { ok: false, field: "groupName", error: "Team / Group Name must be between 2 and 80 characters." };
	}
	if (!SLUG_REGEX.test(slug)) {
		return {
			ok: false,
			field: "groupSlug",
			error: "Group handle must be 3–40 chars using lowercase letters, numbers, hyphens (-), or underscores (_).",
		};
	}
	if (!validation.ok) return validation;

	const member = validation.data;
	const otpProof = await verifyPhoneProof(member.phone, payload.otpToken, payload.sessionToken);
	if (!otpProof.ok) {
		return { ok: false, field: "phone", error: otpProof.error };
	}

	const existingGroup = await env.DB.prepare("SELECT slug FROM groups WHERE slug = ?").bind(slug).first<{ slug: string }>();
	if (existingGroup) {
		return { ok: false, field: "groupSlug", error: `Group handle "@${slug}" is already claimed.` };
	}
	if (await emailExistsInTeam(member.email)) {
		return {
			ok: false,
			field: "email",
			error: `This email ID (${member.email}) is already registered in an OUT Smart team. Each student may join only one team.`,
		};
	}

	const nowStr = nowIstString();
	await env.DB.batch([
		env.DB.prepare(
			`INSERT INTO groups (slug, group_name, primary_college, status, member_count, captain_email, created_at, completed_at, crm_synced, competition_stage, phase2_group, phase1_score)
			 VALUES (?, ?, ?, 'INCOMPLETE', 1, ?, ?, '', 'PENDING', 'Registered', '', NULL)`,
		).bind(slug, groupName, member.college, member.email, nowStr),
		env.DB.prepare(
			`INSERT INTO members (email, group_slug, role, full_name, phone, college, course, stream, year, joined_at)
			 VALUES (?, ?, 'Captain', ?, ?, ?, ?, ?, ?, ?)
			 ON CONFLICT(email) DO UPDATE SET
			   group_slug = excluded.group_slug,
			   role = excluded.role,
			   full_name = excluded.full_name,
			   phone = excluded.phone,
			   college = excluded.college,
			   course = excluded.course,
			   stream = excluded.stream,
			   year = excluded.year,
			   joined_at = excluded.joined_at`,
		).bind(member.email, slug, member.fullName, member.phone, member.college, member.course, member.stream, member.year, nowStr),
	]);

	if (payload.otpToken) {
		await env.KV.delete("REG_VERIFIED_" + String(payload.otpToken).trim());
	}

	return {
		ok: true,
		message: "Team created! Share your invite link with 2 more members to complete your 3-member roster.",
		group: await getGroupDetails(slug, appUrl),
	};
}

async function joinExistingGroup(payload: Record<string, unknown>, appUrl: string, ctx: ExecutionContext) {
	if (!payload || typeof payload !== "object") {
		return { ok: false, error: "Invalid join payload." };
	}
	const slug = normalizeSlug(payload.groupSlug);
	if (!SLUG_REGEX.test(slug)) {
		return { ok: false, error: "Invalid team handle." };
	}
	const validation = validateMemberPayload(payload);
	if (!validation.ok) return validation;

	const member = validation.data;
	const otpProof = await verifyPhoneProof(member.phone, payload.otpToken, payload.sessionToken);
	if (!otpProof.ok) {
		return { ok: false, field: "phone", error: otpProof.error };
	}

	const group = await env.DB.prepare("SELECT * FROM groups WHERE slug = ?").bind(slug).first<GroupRow>();
	if (!group) {
		return {
			ok: false,
			notFound: true,
			error: `Team "@${slug}" could not be found. It may have been removed or not yet registered.`,
		};
	}

	if (normalizeCollege(member.college) !== normalizeCollege(group.primary_college)) {
		return {
			ok: false,
			field: "college",
			error: `Same-college eligibility rule: All 3 members must belong to "${group.primary_college}". Registration from a different college is not allowed.`,
		};
	}

	if (group.member_count >= MAX_TEAM_SIZE || group.status === "READY") {
		return {
			ok: false,
			teamFull: true,
			error: "This team already has 3/3 members and its roster is locked.",
			group: await getGroupDetails(slug, appUrl),
		};
	}

	if (await emailExistsInTeam(member.email)) {
		return {
			ok: false,
			field: "email",
			error: `This email ID (${member.email}) is already registered in an OUT Smart team. Each student may join only one team.`,
		};
	}

	const nowStr = nowIstString();
	// Conditional atomic seat claim on groups first so concurrent 4th requests cannot slip past the 3-member gate
	const upd = await env.DB.prepare(
		`UPDATE groups
		 SET member_count = member_count + 1,
		     status = CASE WHEN member_count + 1 >= ? THEN 'READY' ELSE 'INCOMPLETE' END,
		     completed_at = CASE WHEN member_count + 1 >= ? THEN ? ELSE '' END,
		     crm_synced = CASE WHEN member_count + 1 >= ? THEN 'SYNCING' ELSE crm_synced END
		 WHERE slug = ? AND member_count < ? AND status != 'READY'`,
	)
		.bind(MAX_TEAM_SIZE, MAX_TEAM_SIZE, nowStr, MAX_TEAM_SIZE, slug, MAX_TEAM_SIZE)
		.run();

	if (!upd.meta || upd.meta.changes === 0) {
		return {
			ok: false,
			teamFull: true,
			error: "This team just reached 3/3 members and locked.",
			group: await getGroupDetails(slug, appUrl),
		};
	}

	await env.DB.prepare(
		`INSERT INTO members (email, group_slug, role, full_name, phone, college, course, stream, year, joined_at)
		 VALUES (?, ?, 'Member', ?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(email) DO UPDATE SET
		   group_slug = excluded.group_slug,
		   role = excluded.role,
		   full_name = excluded.full_name,
		   phone = excluded.phone,
		   college = excluded.college,
		   course = excluded.course,
		   stream = excluded.stream,
		   year = excluded.year,
		   joined_at = excluded.joined_at`,
	)
		.bind(member.email, slug, member.fullName, member.phone, member.college, member.course, member.stream, member.year, nowStr)
		.run();

	if (payload.otpToken) {
		await env.KV.delete("REG_VERIFIED_" + String(payload.otpToken).trim());
	}

	const updatedGroup = await env.DB.prepare("SELECT * FROM groups WHERE slug = ?").bind(slug).first<GroupRow>();
	const isCompleting = Boolean(updatedGroup && updatedGroup.member_count >= MAX_TEAM_SIZE);

	if (isCompleting && updatedGroup) {
		const rosterRes = await env.DB.prepare("SELECT * FROM members WHERE group_slug = ? ORDER BY rowid ASC")
			.bind(slug)
			.all<MemberRow>();
		ctx.waitUntil(fireZohoWebhook(updatedGroup, rosterRes.results || [], appUrl));
	}

	return {
		ok: true,
		teamCompleted: isCompleting,
		message: isCompleting
			? "Team complete (3/3)! Your roster is now confirmed and locked as READY."
			: "Welcome aboard! You joined as Member 2/3. One more member needed to complete the team.",
		group: await getGroupDetails(slug, appUrl),
	};
}

async function sendRegistrationOtp(rawPhone: unknown, rawEmail?: unknown) {
	const phone = normalizePhone(rawPhone);
	if (!PHONE_REGEX.test(phone)) {
		return { ok: false, error: "Enter a valid 10-digit mobile number before requesting OTP." };
	}

	const cooldown = await env.KV.get("REG_OTP_COOL_" + phone);
	if (cooldown) {
		return { ok: false, error: "Please wait a few seconds before requesting another OTP." };
	}

	const otp = generateSixDigitOtp();
	await Promise.all([
		env.KV.put("REG_OTP_" + phone, JSON.stringify({ otp, attempts: 0 }), { expirationTtl: OTP_TTL_SECONDS }),
		env.KV.put("REG_OTP_COOL_" + phone, "1", { expirationTtl: 60 }),
	]);

	const msgText = String(env.SMS_OTP_TEMPLATE || "Your OTP for OUTSMART - Quiz by NEXT IAS is {OTP}.")
		.replace(/\{OTP\}/g, otp)
		.replace(/\{#var#\}/g, otp);
	const sms = await dispatchRawSms(phone, msgText, "REGISTRATION");
	if (!sms.sent && rawEmail && EMAIL_REGEX.test(normalizeEmail(rawEmail))) {
		await dispatchEmailViaResend(
			normalizeEmail(rawEmail),
			"OUT Smart — Your Verification OTP: " + otp,
			`Your 6-digit OTP for ${env.PROGRAM_NAME} is: ${otp}\nValid for 10 minutes.`,
		);
	}

	const demoMode = getDemoMode();
	if (!sms.sent && sms.errorMessage && !demoMode) {
		return { ok: false, error: sms.errorMessage };
	}

	const showDemo = Boolean(demoMode && !sms.sent);
	return {
		ok: true,
		phone,
		demoOtp: showDemo ? otp : "",
		message: sms.sent
			? `OTP sent via SMS to +91-${phone}.`
			: sms.errorMessage
				? `SMS notice (${sms.errorMessage}) — Demo OTP: ${otp}`
				: `OTP sent to +91-${phone}` + (showDemo ? ` (Demo OTP: ${otp})` : "."),
	};
}

async function verifyRegistrationOtp(rawPhone: unknown, rawOtp: unknown) {
	const phone = normalizePhone(rawPhone);
	const otp = String(rawOtp || "").replace(/\D/g, "").trim();
	if (!PHONE_REGEX.test(phone)) return { ok: false, error: "Invalid 10-digit mobile number." };
	if (!/^\d{6}$/.test(otp)) return { ok: false, error: "Enter the 6-digit OTP." };

	const key = "REG_OTP_" + phone;
	const raw = await env.KV.get(key);
	if (!raw) return { ok: false, error: "OTP expired or not requested. Click Send OTP again." };

	const record = JSON.parse(raw) as { otp: string; attempts: number };
	if (record.attempts >= 5) {
		await env.KV.delete(key);
		return { ok: false, error: "Too many invalid attempts. Please request a new OTP." };
	}

	if (!(await timingSafeStringEqual(record.otp, otp))) {
		record.attempts += 1;
		await env.KV.put(key, JSON.stringify(record), { expirationTtl: OTP_TTL_SECONDS });
		return { ok: false, error: "Incorrect OTP. Please try again." };
	}

	await env.KV.delete(key);
	const otpToken = crypto.randomUUID();
	await env.KV.put("REG_VERIFIED_" + otpToken, phone, { expirationTtl: VERIFIED_PHONE_TTL_SECONDS });
	return { ok: true, phone, otpToken, message: `Mobile number +91-${phone} verified!` };
}

async function findMemberByIdentifier(rawIdentifier: unknown): Promise<MemberRow | null> {
	const val = String(rawIdentifier || "").trim();
	if (!val) return null;
	if (val.includes("@")) {
		return (await env.DB.prepare("SELECT * FROM members WHERE email = ?").bind(normalizeEmail(val)).first<MemberRow>()) || null;
	}
	const phone = normalizePhone(val);
	if (!PHONE_REGEX.test(phone)) return null;
	return (await env.DB.prepare("SELECT * FROM members WHERE phone = ? LIMIT 1").bind(phone).first<MemberRow>()) || null;
}

async function sendLoginOtp(rawIdentifier: unknown) {
	const member = await findMemberByIdentifier(rawIdentifier);
	if (!member) {
		return { ok: false, error: "No registered student found with that Email ID or 10-digit Mobile Number." };
	}

	const otp = generateSixDigitOtp();
	await env.KV.put(
		"LOGIN_OTP_" + member.email,
		JSON.stringify({ otp, email: member.email, phone: member.phone, attempts: 0 }),
		{ expirationTtl: OTP_TTL_SECONDS },
	);

	const msgText = String(env.SMS_OTP_TEMPLATE || "Your OTP for OUTSMART - Quiz by NEXT IAS is {OTP}.")
		.replace(/\{OTP\}/g, otp)
		.replace(/\{#var#\}/g, otp);
	const sms = await dispatchRawSms(member.phone, msgText, "SIGN_IN");
	const demoMode = getDemoMode();
	if (!sms.sent && sms.errorMessage && !demoMode) {
		return { ok: false, error: sms.errorMessage };
	}

	const showDemo = Boolean(demoMode && !sms.sent);
	const maskedPhone = "******" + member.phone.slice(-4);
	return {
		ok: true,
		maskedPhone,
		demoOtp: showDemo ? otp : "",
		message: sms.sent
			? `Login OTP sent via SMS to ${maskedPhone}.`
			: sms.errorMessage
				? `SMS notice (${sms.errorMessage}) — Demo OTP: ${otp}`
				: `Login OTP sent to ${maskedPhone}` + (showDemo ? ` (Demo OTP: ${otp})` : "."),
	};
}

async function buildStudentDashboardData(email: string, appUrl: string) {
	const me = await env.DB.prepare("SELECT * FROM members WHERE email = ?").bind(normalizeEmail(email)).first<MemberRow>();
	if (!me) return null;

	const team = me.group_slug ? await getGroupDetails(me.group_slug, appUrl) : null;
	const validTeam = team && team.found ? team : null;

	let teammates: Array<Record<string, unknown>> = [];
	if (me.group_slug) {
		const res = await env.DB.prepare("SELECT * FROM members WHERE group_slug = ? ORDER BY rowid ASC")
			.bind(me.group_slug)
			.all<MemberRow>();
		teammates = (res.results || []).map((m) => ({
			role: m.role,
			fullName: m.full_name,
			email: m.email,
			college: m.college,
			course: m.course || "",
			stream: m.stream,
			year: m.year,
			isMe: normalizeEmail(m.email) === normalizeEmail(me.email),
		}));
	}

	return {
		student: {
			fullName: me.full_name,
			email: me.email,
			phone: me.phone,
			college: me.college,
			course: me.course || "",
			stream: me.stream,
			year: me.year,
			role: me.role || "Unassigned",
			slug: me.group_slug || "",
		},
		team: validTeam,
		teammates,
	};
}

async function verifyLoginOtp(rawIdentifier: unknown, rawOtp: unknown, appUrl: string) {
	const otp = String(rawOtp || "").replace(/\D/g, "").trim();
	if (!/^\d{6}$/.test(otp)) return { ok: false, error: "Enter the 6-digit login OTP." };

	const member = await findMemberByIdentifier(rawIdentifier);
	if (!member) return { ok: false, error: "Student account not found." };

	const key = "LOGIN_OTP_" + member.email;
	const raw = await env.KV.get(key);
	if (!raw) return { ok: false, error: "Login OTP expired or not requested. Request a new OTP." };

	const record = JSON.parse(raw) as { otp: string; attempts: number };
	if (record.attempts >= 5) {
		await env.KV.delete(key);
		return { ok: false, error: "Too many invalid attempts. Request a new login OTP." };
	}
	if (!(await timingSafeStringEqual(record.otp, otp))) {
		record.attempts += 1;
		await env.KV.put(key, JSON.stringify(record), { expirationTtl: OTP_TTL_SECONDS });
		return { ok: false, error: "Incorrect OTP. Please try again." };
	}

	await env.KV.delete(key);
	const sessionToken = crypto.randomUUID();
	await env.KV.put("SESSION_" + sessionToken, JSON.stringify({ email: member.email, phone: member.phone }), {
		expirationTtl: SESSION_TTL_SECONDS,
	});
	return { ok: true, sessionToken, dashboard: await buildStudentDashboardData(member.email, appUrl) };
}

async function reconcileGroupAfterDeparture(oldSlug: string, wasCaptain: boolean): Promise<void> {
	if (!oldSlug) return;
	const remainingRes = await env.DB.prepare("SELECT * FROM members WHERE group_slug = ? ORDER BY rowid ASC")
		.bind(oldSlug)
		.all<MemberRow>();
	const remaining = remainingRes.results || [];
	if (remaining.length === 0) {
		await env.DB.prepare("DELETE FROM groups WHERE slug = ?").bind(oldSlug).run();
		return;
	}
	await env.DB.prepare("UPDATE groups SET status = 'INCOMPLETE', member_count = ?, completed_at = '' WHERE slug = ?")
		.bind(remaining.length, oldSlug)
		.run();
	if (wasCaptain) {
		const newCap = remaining[0];
		await env.DB.batch([
			env.DB.prepare("UPDATE members SET role = 'Captain' WHERE email = ?").bind(newCap.email),
			env.DB.prepare("UPDATE groups SET captain_email = ? WHERE slug = ?").bind(newCap.email, oldSlug),
		]);
	}
}

async function searchTeamsByHandle(sessionToken: unknown, rawQuery: unknown) {
	const sess = await getSession(sessionToken);
	if (!sess) return { ok: false, authError: true, error: "Session expired. Please sign in again." };

	const me = await env.DB.prepare("SELECT group_slug FROM members WHERE email = ?")
		.bind(normalizeEmail(sess.email))
		.first<{ group_slug: string }>();
	const mySlug = me ? me.group_slug : "";
	const q = normalizeSlug(rawQuery);

	const rowsRes = await env.DB.prepare("SELECT * FROM groups ORDER BY member_count ASC, slug ASC LIMIT 100").all<GroupRow>();
	const teams = (rowsRes.results || [])
		.filter((g) => !q || g.slug.includes(q) || g.group_name.toLowerCase().includes(q))
		.map((g) => ({
			slug: g.slug,
			groupName: g.group_name,
			primaryCollege: g.primary_college,
			status: g.member_count >= MAX_TEAM_SIZE ? "READY" : "INCOMPLETE",
			memberCount: g.member_count,
			maxTeamSize: MAX_TEAM_SIZE,
			isFull: g.member_count >= MAX_TEAM_SIZE,
			isMyTeam: g.slug === mySlug,
			captainEmail: g.captain_email,
		}))
		.sort((a, b) => {
			if (q) {
				if (a.slug === q && b.slug !== q) return -1;
				if (b.slug === q && a.slug !== q) return 1;
			}
			if (a.isFull !== b.isFull) return a.isFull ? 1 : -1;
			return a.slug.localeCompare(b.slug);
		});

	return { ok: true, teams: teams.slice(0, 20) };
}

async function updateTeamName(sessionToken: unknown, rawGroupName: unknown, appUrl: string) {
	const sess = await getSession(sessionToken);
	if (!sess) return { ok: false, authError: true, error: "Session expired. Please sign in again." };

	const newName = sanitizeText(rawGroupName);
	if (newName.length < 2 || newName.length > 80) {
		return { ok: false, error: "Team Name must be between 2 and 80 characters." };
	}

	const me = await env.DB.prepare("SELECT * FROM members WHERE email = ?")
		.bind(normalizeEmail(sess.email))
		.first<MemberRow>();
	if (!me || !me.group_slug) return { ok: false, error: "You are not currently in any team." };
	if (me.role !== "Captain") return { ok: false, error: "Only the Team Captain can edit the team name." };

	await env.DB.prepare("UPDATE groups SET group_name = ? WHERE slug = ?").bind(newName, me.group_slug).run();
	return { ok: true, message: `Team name updated to "${newName}".`, dashboard: await buildStudentDashboardData(sess.email, appUrl) };
}

async function transferCaptaincy(sessionToken: unknown, rawTargetEmail: unknown, appUrl: string) {
	const sess = await getSession(sessionToken);
	if (!sess) return { ok: false, authError: true, error: "Session expired. Please sign in again." };

	const targetEmail = normalizeEmail(rawTargetEmail);
	if (!EMAIL_REGEX.test(targetEmail)) return { ok: false, error: "Select a valid teammate." };
	if (targetEmail === normalizeEmail(sess.email)) return { ok: false, error: "You are already the Captain." };

	const me = await env.DB.prepare("SELECT * FROM members WHERE email = ?")
		.bind(normalizeEmail(sess.email))
		.first<MemberRow>();
	if (!me || !me.group_slug) return { ok: false, error: "You are not currently in any team." };
	if (me.role !== "Captain") return { ok: false, error: "Only the current Captain can change or transfer captaincy." };

	const target = await env.DB.prepare("SELECT * FROM members WHERE email = ? AND group_slug = ?")
		.bind(targetEmail, me.group_slug)
		.first<MemberRow>();
	if (!target) return { ok: false, error: "Selected student is not in your team." };

	await env.DB.batch([
		env.DB.prepare("UPDATE members SET role = 'Member' WHERE email = ?").bind(me.email),
		env.DB.prepare("UPDATE members SET role = 'Captain' WHERE email = ?").bind(target.email),
		env.DB.prepare("UPDATE groups SET captain_email = ? WHERE slug = ?").bind(target.email, me.group_slug),
	]);

	return { ok: true, message: "Captaincy transferred successfully!", dashboard: await buildStudentDashboardData(sess.email, appUrl) };
}

async function switchStudentTeam(sessionToken: unknown, rawTargetSlug: unknown, appUrl: string, ctx: ExecutionContext) {
	const sess = await getSession(sessionToken);
	if (!sess) return { ok: false, authError: true, error: "Session expired. Please sign in again." };

	const targetSlug = normalizeSlug(rawTargetSlug);
	if (!SLUG_REGEX.test(targetSlug)) return { ok: false, error: "Enter a valid team handle." };

	const targetGroup = await env.DB.prepare("SELECT * FROM groups WHERE slug = ?").bind(targetSlug).first<GroupRow>();
	if (!targetGroup) return { ok: false, error: `Team "@${targetSlug}" was not found.` };
	if (targetGroup.member_count >= MAX_TEAM_SIZE || targetGroup.status === "READY") {
		return { ok: false, error: `Team "@${targetSlug}" already has 3/3 members and is locked.` };
	}

	const me = await env.DB.prepare("SELECT * FROM members WHERE email = ?")
		.bind(normalizeEmail(sess.email))
		.first<MemberRow>();
	if (!me) return { ok: false, error: "Student profile not found." };
	if (me.group_slug === targetSlug) return { ok: false, error: `You are already in "@${targetSlug}".` };

	if (normalizeCollege(me.college) !== normalizeCollege(targetGroup.primary_college)) {
		return {
			ok: false,
			error: `Same-college rule: You belong to "${me.college}", so you cannot join a team from "${targetGroup.primary_college}".`,
		};
	}

	const nowStr = nowIstString();
	const claim = await env.DB.prepare(
		`UPDATE groups
		 SET member_count = member_count + 1,
		     status = CASE WHEN member_count + 1 >= ? THEN 'READY' ELSE 'INCOMPLETE' END,
		     completed_at = CASE WHEN member_count + 1 >= ? THEN ? ELSE '' END
		 WHERE slug = ? AND member_count < ? AND status != 'READY'`,
	)
		.bind(MAX_TEAM_SIZE, MAX_TEAM_SIZE, nowStr, targetSlug, MAX_TEAM_SIZE)
		.run();

	if (!claim.meta || claim.meta.changes === 0) {
		return { ok: false, error: `Team "@${targetSlug}" just filled up (3/3) and is locked.` };
	}

	const oldSlug = me.group_slug;
	const wasCaptain = me.role === "Captain";

	await env.DB.prepare("UPDATE members SET group_slug = ?, role = 'Member', joined_at = ? WHERE email = ?")
		.bind(targetSlug, nowStr, me.email)
		.run();

	if (oldSlug) {
		await reconcileGroupAfterDeparture(oldSlug, wasCaptain);
	}

	const refreshedTarget = await env.DB.prepare("SELECT * FROM groups WHERE slug = ?").bind(targetSlug).first<GroupRow>();
	const isCompleting = Boolean(refreshedTarget && refreshedTarget.member_count >= MAX_TEAM_SIZE);
	if (isCompleting && refreshedTarget) {
		const rosterRes = await env.DB.prepare("SELECT * FROM members WHERE group_slug = ? ORDER BY rowid ASC")
			.bind(targetSlug)
			.all<MemberRow>();
		ctx.waitUntil(fireZohoWebhook(refreshedTarget, rosterRes.results || [], appUrl));
	}

	return {
		ok: true,
		message: isCompleting
			? `Switched to "@${targetSlug}"! Team is now READY (3/3).`
			: `Switched to "@${targetSlug}" successfully!`,
		dashboard: await buildStudentDashboardData(sess.email, appUrl),
	};
}

async function leaveCurrentTeam(sessionToken: unknown, appUrl: string) {
	const sess = await getSession(sessionToken);
	if (!sess) return { ok: false, authError: true, error: "Session expired. Please sign in again." };

	const me = await env.DB.prepare("SELECT * FROM members WHERE email = ?")
		.bind(normalizeEmail(sess.email))
		.first<MemberRow>();
	if (!me || !me.group_slug) return { ok: false, error: "You are not currently in any team." };

	const oldSlug = me.group_slug;
	const wasCaptain = me.role === "Captain";
	await env.DB.prepare("UPDATE members SET group_slug = '', role = 'Unassigned' WHERE email = ?").bind(me.email).run();
	await reconcileGroupAfterDeparture(oldSlug, wasCaptain);

	return {
		ok: true,
		message: "You have left your previous team. Search by handle to join another team or create a new one.",
		dashboard: await buildStudentDashboardData(sess.email, appUrl),
	};
}

async function sendTeammateInvite(payload: Record<string, unknown>, appUrl: string) {
	if (!payload || typeof payload !== "object") {
		return { ok: false, error: "Invalid invite payload." };
	}
	const slug = normalizeSlug(payload.groupSlug);
	const fullName = sanitizeText(payload.fullName);
	const email = normalizeEmail(payload.email);
	const phone = normalizePhone(payload.phone);

	if (!SLUG_REGEX.test(slug)) return { ok: false, error: "Invalid team handle." };
	if (fullName.length < 2 || fullName.length > 100) {
		return { ok: false, field: "inv-fullName", error: "Enter teammate Full Name (at least 2 characters)." };
	}
	if (!EMAIL_REGEX.test(email)) {
		return { ok: false, field: "inv-email", error: "Enter a valid teammate Email ID." };
	}
	if (!PHONE_REGEX.test(phone)) {
		return { ok: false, field: "inv-phone", error: "Enter a valid 10-digit teammate mobile number." };
	}

	const group = await env.DB.prepare("SELECT * FROM groups WHERE slug = ?").bind(slug).first<GroupRow>();
	if (!group) return { ok: false, error: `Team "@${slug}" not found.` };
	if (group.member_count >= MAX_TEAM_SIZE || group.status === "READY") {
		return { ok: false, error: "This team already has 3/3 members and is locked." };
	}
	if (await emailExistsInTeam(email)) {
		return { ok: false, field: "inv-email", error: `This email (${email}) is already registered in an OUT Smart team.` };
	}

	const baseUrl = `${appUrl}?join=${encodeURIComponent(slug)}`;
	const personalUrl = `${baseUrl}&pname=${encodeURIComponent(fullName)}&pemail=${encodeURIComponent(email)}&pphone=${encodeURIComponent(phone)}`;
	const smsMsg = `Hi ${fullName}, join team "${group.group_name}" (${group.primary_college}) for ${env.PROGRAM_NAME}. Verify OTP & join: ${personalUrl}`;
	const sms = await dispatchRawSms(phone, smsMsg, "TEAMMATE_INVITE");

	const emailBody = [
		`Hi ${fullName},`,
		"",
		`You have been invited by your Team Captain to join "${group.group_name}" (@${slug}) from ${group.primary_college} for ${env.PROGRAM_NAME}.`,
		"",
		"Click the link below to verify your mobile number via OTP and complete your registration (same-college UG students only):",
		personalUrl,
		"",
		"Important: Phase I Written Qualifier is on 31st January (11:30 AM - 1:30 PM IST).",
		"",
		"— OUT Smart Organizing Team (Quiz by NEXT IAS)",
	].join("\n");
	const emailRes = await dispatchEmailViaResend(email, `Team Invite: Join "${group.group_name}" — ${env.PROGRAM_NAME}`, emailBody);

	const waText = `Hi ${fullName}! Join my ${env.PROGRAM_NAME} quiz team "${group.group_name}" (${group.primary_college}). Click to verify your mobile OTP & join: ${personalUrl}`;
	const waHref = `https://wa.me/91${phone}?text=${encodeURIComponent(waText)}`;

	return {
		ok: true,
		personalInviteUrl: personalUrl,
		waHref,
		smsSent: sms.sent,
		smsStatus: sms.sent ? "SMS Sent" : sms.errorMessage ? `SMS: ${sms.errorMessage}` : "SMS Logged (Demo Mode)",
		emailSent: emailRes.sent,
		emailStatus: emailRes.sent ? "Email Sent" : `Email Prepared (${emailRes.notice || "Demo"})`,
		message: `Invite prepared for ${fullName} (${email} / +91-${phone}).`,
	};
}

async function buildAdminDashboardData() {
	const groupsRes = await env.DB.prepare("SELECT * FROM groups ORDER BY created_at DESC").all<GroupRow>();
	const membersRes = await env.DB.prepare("SELECT * FROM members WHERE group_slug != '' ORDER BY rowid ASC").all<MemberRow>();

	const membersBySlug = new Map<string, MemberRow[]>();
	for (const m of membersRes.results || []) {
		const list = membersBySlug.get(m.group_slug) || [];
		list.push(m);
		membersBySlug.set(m.group_slug, list);
	}

	const groupCounts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
	let readyTeams = 0;
	let shortlistedCount = 0;
	let finalistCount = 0;
	let totalParticipants = 0;
	const collegeSet = new Set<string>();

	const teams = (groupsRes.results || []).map((g) => {
		const members = membersBySlug.get(g.slug) || [];
		const stage = g.competition_stage || "Registered";
		const p2Group = (g.phase2_group || "").toUpperCase();
		if (g.status === "READY") readyTeams++;
		if (stage !== "Registered") shortlistedCount++;
		if (stage === "Finalist" || stage === "Winner") finalistCount++;
		if (p2Group && Object.prototype.hasOwnProperty.call(groupCounts, p2Group)) groupCounts[p2Group]++;
		if (g.primary_college) collegeSet.add(g.primary_college.toLowerCase());
		totalParticipants += members.length;

		return {
			slug: g.slug,
			groupName: g.group_name,
			primaryCollege: g.primary_college,
			status: g.status,
			memberCount: members.length,
			captainEmail: g.captain_email,
			createdAt: g.created_at,
			completedAt: g.completed_at || "",
			competitionStage: stage,
			phase2Group: p2Group,
			phase1Score: g.phase1_score !== null && g.phase1_score !== undefined ? g.phase1_score : "",
			members: members.map((m) => ({
				role: m.role,
				fullName: m.full_name,
				email: m.email,
				phone: m.phone,
				college: m.college,
				course: m.course || "",
				stream: m.stream,
				year: m.year,
			})),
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
			groupCounts,
		},
		teams,
	};
}

async function verifyAdminPasscode(rawPasscode: unknown) {
	const code = String(rawPasscode || "").trim();
	const expected = getAdminPasscode();
	if (!code || !(await timingSafeStringEqual(code, expected))) {
		return { ok: false, error: "Invalid Admin passcode." };
	}
	const adminToken = crypto.randomUUID();
	await env.KV.put("ADMIN_SESSION_" + adminToken, "1", { expirationTtl: SESSION_TTL_SECONDS });
	return { ok: true, adminToken, dashboard: await buildAdminDashboardData() };
}

async function adminUpdateTeamPhase(adminToken: unknown, rawSlug: unknown, updates: Record<string, unknown>) {
	if (!(await isValidAdminSession(adminToken))) {
		return { ok: false, authError: true, error: "Admin session expired. Please sign in again." };
	}
	const slug = normalizeSlug(rawSlug);
	const group = await env.DB.prepare("SELECT * FROM groups WHERE slug = ?").bind(slug).first<GroupRow>();
	if (!group) return { ok: false, error: "Team not found." };

	const stage = updates?.competitionStage ? String(updates.competitionStage).trim() : group.competition_stage || "Registered";
	let p2Group = updates?.phase2Group !== undefined ? String(updates.phase2Group).trim().toUpperCase() : group.phase2_group || "";
	const score = updates?.phase1Score !== undefined ? updates.phase1Score : group.phase1_score;

	if (!COMPETITION_STAGES.includes(stage as (typeof COMPETITION_STAGES)[number])) {
		return { ok: false, error: "Invalid competition stage." };
	}
	if (p2Group && !PHASE_2_GROUPS.includes(p2Group as (typeof PHASE_2_GROUPS)[number])) {
		return { ok: false, error: "Phase II group must be A–E." };
	}

	let nextStage = stage;
	if (p2Group && (nextStage === "Registered" || nextStage === "Shortlisted for Phase II")) {
		nextStage = "Assigned Group A-E";
	}
	if (nextStage === "Registered") p2Group = "";

	const allGroups = (await env.DB.prepare("SELECT slug, competition_stage, phase2_group FROM groups").all<{
		slug: string;
		competition_stage: string;
		phase2_group: string;
	}>()).results || [];

	const shortlistedCount = allGroups.filter(
		(g) => (g.slug === slug ? nextStage : g.competition_stage || "Registered") !== "Registered",
	).length;
	const groupCount = p2Group
		? allGroups.filter((g) => (g.slug === slug ? p2Group : g.phase2_group || "") === p2Group).length
		: 0;

	if (nextStage !== "Registered" && shortlistedCount > MAX_PHASE_2_TEAMS) {
		return { ok: false, error: `Phase II shortlist limit reached (max ${MAX_PHASE_2_TEAMS} teams).` };
	}
	if (p2Group && groupCount > MAX_TEAMS_PER_GROUP) {
		return { ok: false, error: `Group ${p2Group} already has ${MAX_TEAMS_PER_GROUP} teams (max 5 per group).` };
	}

	const cleanScore = score === "" || score === null || score === undefined || Number.isNaN(Number(score)) ? null : Number(score);
	await env.DB.prepare("UPDATE groups SET competition_stage = ?, phase2_group = ?, phase1_score = ? WHERE slug = ?")
		.bind(nextStage, p2Group, cleanScore, slug)
		.run();

	return { ok: true, message: `Updated team "@${slug}".`, dashboard: await buildAdminDashboardData() };
}

async function adminShortlistTop25AndAssign(adminToken: unknown, actionMode: unknown) {
	if (!(await isValidAdminSession(adminToken))) {
		return { ok: false, authError: true, error: "Admin session expired. Please sign in again." };
	}
	const allGroups = (await env.DB.prepare("SELECT * FROM groups").all<GroupRow>()).results || [];

	if (actionMode === "shortlist_top25") {
		const ready = allGroups
			.filter((g) => g.status === "READY")
			.sort((a, b) => {
				const sDiff = Number(b.phase1_score || 0) - Number(a.phase1_score || 0);
				if (sDiff !== 0) return sDiff;
				return String(a.completed_at || a.created_at).localeCompare(String(b.completed_at || b.created_at));
			})
			.slice(0, MAX_PHASE_2_TEAMS);

		const stmts = ready
			.filter((g) => !g.competition_stage || g.competition_stage === "Registered")
			.map((g) =>
				env.DB.prepare("UPDATE groups SET competition_stage = 'Shortlisted for Phase II' WHERE slug = ?").bind(g.slug),
			);
		if (stmts.length) await env.DB.batch(stmts);
	} else if (actionMode === "assign_groups") {
		const shortlisted = allGroups
			.filter((g) => g.competition_stage && g.competition_stage !== "Registered")
			.sort((a, b) => Number(b.phase1_score || 0) - Number(a.phase1_score || 0))
			.slice(0, MAX_PHASE_2_TEAMS);

		const stmts = shortlisted.map((g, idx) =>
			env.DB.prepare("UPDATE groups SET competition_stage = 'Assigned Group A-E', phase2_group = ? WHERE slug = ?").bind(
				PHASE_2_GROUPS[idx % PHASE_2_GROUPS.length],
				g.slug,
			),
		);
		if (stmts.length) await env.DB.batch(stmts);
	}

	return {
		ok: true,
		message:
			actionMode === "shortlist_top25"
				? "Shortlisted up to Top 25 READY teams for Phase II!"
				: "Assigned shortlisted teams into Groups A–E (max 5 per group)!",
		dashboard: await buildAdminDashboardData(),
	};
}

function buildGoogleScriptShim(): string {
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

async function renderHtmlPage(url: URL): Promise<string> {
	const rawJoin = url.searchParams.get("join") || "";
	const joinSlug = normalizeSlug(rawJoin);
	const isInviteMode = Boolean(rawJoin.trim());
	const isAdminMode = Boolean(
		url.searchParams.get("admin") === "1" ||
			String(url.searchParams.get("admin") || "").toLowerCase() === "true" ||
			String(url.searchParams.get("mode") || "").toLowerCase() === "admin",
	);
	const isRegisterView = Boolean(
		String(url.searchParams.get("view") || "").toLowerCase() === "register" ||
			url.searchParams.get("register") === "1",
	);

	const appUrl = url.origin;
	let initialGroup = null;
	if (isInviteMode) {
		initialGroup = joinSlug
			? await getGroupDetails(joinSlug, appUrl)
			: { found: false, slug: rawJoin.trim().toLowerCase(), error: "Invalid team invite handle." };
	}

	const colleges = await getCollegesList();
	const bootConfigJson = JSON.stringify({
		programName: env.PROGRAM_NAME,
		tagline: env.PROGRAM_TAGLINE,
		phase1DatetimeIso: env.PHASE_1_DATETIME_ISO,
		referenceUrl: env.NEXTIAS_REFERENCE_URL,
		logoUrl: env.NEXTIAS_LOGO_URL,
		appUrl,
		isInviteMode,
		isAdminMode,
		isRegisterView,
		joinSlug: joinSlug || rawJoin.trim().toLowerCase(),
		initialGroup,
		invitePrefill: isInviteMode
			? {
					fullName: sanitizeText(url.searchParams.get("pname") || ""),
					email: normalizeEmail(url.searchParams.get("pemail") || ""),
					phone: normalizePhone(url.searchParams.get("pphone") || ""),
				}
			: null,
		colleges,
		commonCourses: COMMON_COURSES,
		allowedStreams: ALLOWED_STREAMS,
		allowedYears: ALLOWED_YEARS,
		phase2Groups: PHASE_2_GROUPS,
		competitionStages: COMPETITION_STAGES,
		maxTeamSize: MAX_TEAM_SIZE,
	}).replace(/<\//g, "<\\/");

	return INDEX_HTML.replace("<?!= include('Styles'); ?>", STYLES_HTML)
		.replace("<?!= bootConfigJson ?>", bootConfigJson)
		.replace("<?!= include('Scripts'); ?>", buildGoogleScriptShim() + "\n" + SCRIPTS_HTML);
}

export default {
	async fetch(request: Request, _env: unknown, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);
		try {
			await ensureSchema();

			if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
				const html = await renderHtmlPage(url);
				return new Response(html, {
					status: 200,
					headers: { "Content-Type": "text/html; charset=utf-8" },
				});
			}

			if (request.method === "GET" && url.pathname === "/health") {
				return Response.json({ ok: true, service: "outsmart-nextias" });
			}

			if (request.method === "POST" && url.pathname === "/api/rpc") {
				const body = (await request.json()) as { fn?: string; args?: unknown[] };
				const fn = String(body.fn || "");
				const args = Array.isArray(body.args) ? body.args : [];
				const appUrl = url.origin;
				let result: unknown;

				switch (fn) {
					case "checkSlugAvailability":
						result = await checkSlugAvailability(args[0]);
						break;
					case "getGroupDetails":
						result = await getGroupDetails(args[0], appUrl);
						break;
					case "createGroupAndCaptain":
						result = await createGroupAndCaptain((args[0] || {}) as Record<string, unknown>, appUrl);
						break;
					case "joinExistingGroup":
						result = await joinExistingGroup((args[0] || {}) as Record<string, unknown>, appUrl, ctx);
						break;
					case "getCollegesList":
						result = await getCollegesList();
						break;
					case "sendRegistrationOtp":
						result = await sendRegistrationOtp(args[0], args[1]);
						break;
					case "verifyRegistrationOtp":
						result = await verifyRegistrationOtp(args[0], args[1]);
						break;
					case "sendLoginOtp":
						result = await sendLoginOtp(args[0]);
						break;
					case "verifyLoginOtp":
						result = await verifyLoginOtp(args[0], args[1], appUrl);
						break;
					case "signOutSession":
						if (args[0]) await env.KV.delete("SESSION_" + String(args[0]).trim());
						result = { ok: true };
						break;
					case "getStudentDashboard": {
						const sess = await getSession(args[0]);
						if (!sess) {
							result = { ok: false, authError: true, error: "Session expired. Please sign in again." };
						} else {
							const data = await buildStudentDashboardData(sess.email, appUrl);
							result = data
								? { ok: true, dashboard: data }
								: { ok: false, authError: true, error: "Student record not found." };
						}
						break;
					}
					case "searchTeamsByHandle":
						result = await searchTeamsByHandle(args[0], args[1]);
						break;
					case "updateTeamName":
						result = await updateTeamName(args[0], args[1], appUrl);
						break;
					case "transferCaptaincy":
						result = await transferCaptaincy(args[0], args[1], appUrl);
						break;
					case "switchStudentTeam":
						result = await switchStudentTeam(args[0], args[1], appUrl, ctx);
						break;
					case "leaveCurrentTeam":
						result = await leaveCurrentTeam(args[0], appUrl);
						break;
					case "sendTeammateInvite":
						result = await sendTeammateInvite((args[0] || {}) as Record<string, unknown>, appUrl);
						break;
					case "verifyAdminPasscode":
						result = await verifyAdminPasscode(args[0]);
						break;
					case "getAdminDashboard":
						if (!(await isValidAdminSession(args[0]))) {
							result = { ok: false, authError: true, error: "Admin session expired. Please sign in again." };
						} else {
							result = { ok: true, dashboard: await buildAdminDashboardData() };
						}
						break;
					case "adminUpdateTeamPhase":
						result = await adminUpdateTeamPhase(args[0], args[1], (args[2] || {}) as Record<string, unknown>);
						break;
					case "adminShortlistTop25AndAssign":
						result = await adminShortlistTop25AndAssign(args[0], args[1]);
						break;
					default:
						return Response.json({ __rpcError: `Unknown RPC method: ${fn}` }, { status: 404 });
				}

				return Response.json({ result });
			}

			return new Response("Not Found", { status: 404 });
		} catch (err) {
			logEvent("error", "unhandled_request_error", {
				path: url.pathname,
				error: err instanceof Error ? err.message : String(err),
			});
			return Response.json({ __rpcError: "Internal server error" }, { status: 500 });
		}
	},
} satisfies ExportedHandler;
