export const MAX_TEAM_SIZE = 3;
export const MAX_PHASE_2_TEAMS = 25;
export const MAX_TEAMS_PER_GROUP = 5;
export const OTP_TTL_SECONDS = 600;
export const VERIFIED_PHONE_TTL_SECONDS = 1800;
export const SESSION_TTL_SECONDS = 7200;

export const PHASE_2_GROUPS = ["A", "B", "C", "D", "E"] as const;
export const COMPETITION_STAGES = [
	"Registered",
	"Shortlisted for Phase II",
	"Assigned Group A-E",
	"Finalist",
	"Winner",
] as const;

export const ALLOWED_STREAMS = [
	"Arts / Humanities",
	"Science",
	"Commerce",
	"Engineering / B.Tech",
	"Law",
	"Management",
	"Medical",
	"Other",
] as const;

export const ALLOWED_YEARS = [
	"1st Year",
	"2nd Year",
	"3rd Year",
	"Final Year",
] as const;

export const COMMON_COURSES = [
	"B.A. (Hons)",
	"B.A. Programme",
	"B.Com (Hons)",
	"B.Com",
	"B.Sc. (Hons)",
	"B.Sc.",
	"B.Tech",
	"B.E.",
	"BBA",
	"BMS",
	"BCA",
	"B.A. LL.B. (Hons)",
	"BBA LL.B.",
	"LL.B.",
	"MBBS",
	"BDS",
	"B.Pharm",
	"B.Arch",
	"B.Des",
	"B.Ed",
	"B.Stat / B.Math",
	"B.M.M. / B.J.M.C.",
	"B.Voc",
	"Integrated M.A. / M.Sc.",
	"Other UG Course",
] as const;

export const STARTER_COLLEGES: Array<{ name: string; city: string }> = [
	{ name: "St. Stephen's College, University of Delhi", city: "New Delhi" },
	{ name: "Hindu College, University of Delhi", city: "New Delhi" },
	{ name: "Shri Ram College of Commerce (SRCC)", city: "New Delhi" },
	{ name: "Miranda House, University of Delhi", city: "New Delhi" },
	{ name: "Hansraj College, University of Delhi", city: "New Delhi" },
	{ name: "Kirori Mal College, University of Delhi", city: "New Delhi" },
	{ name: "Lady Shri Ram College for Women (LSR)", city: "New Delhi" },
	{ name: "Ramjas College, University of Delhi", city: "New Delhi" },
	{ name: "Sri Venkateswara College, University of Delhi", city: "New Delhi" },
	{ name: "Delhi Technological University (DTU)", city: "New Delhi" },
	{ name: "Netaji Subhas University of Technology (NSUT)", city: "New Delhi" },
	{ name: "Indian Institute of Technology Delhi (IIT Delhi)", city: "New Delhi" },
	{ name: "Jawaharlal Nehru University (JNU)", city: "New Delhi" },
	{ name: "Jamia Millia Islamia", city: "New Delhi" },
	{ name: "National Law University Delhi (NLUD)", city: "New Delhi" },
	{ name: "University of Allahabad", city: "Prayagraj" },
	{ name: "Motilal Nehru National Institute of Technology (MNNIT)", city: "Prayagraj" },
	{ name: "Banaras Hindu University (BHU)", city: "Varanasi" },
	{ name: "Indian Institute of Technology (BHU) Varanasi", city: "Varanasi" },
	{ name: "University of Lucknow", city: "Lucknow" },
	{ name: "University of Rajasthan", city: "Jaipur" },
	{ name: "Malaviya National Institute of Technology (MNIT)", city: "Jaipur" },
	{ name: "Presidency University", city: "Kolkata" },
	{ name: "Jadavpur University", city: "Kolkata" },
	{ name: "St. Xavier's College, Kolkata", city: "Kolkata" },
	{ name: "Patna University", city: "Patna" },
	{ name: "St. Xavier's College, Mumbai", city: "Mumbai" },
	{ name: "Indian Institute of Technology Bombay (IIT Bombay)", city: "Mumbai" },
	{ name: "Narsee Monjee Institute of Management Studies (NMIMS)", city: "Mumbai" },
	{ name: "Fergusson College", city: "Pune" },
	{ name: "Symbiosis International University", city: "Pune" },
	{ name: "Loyola College", city: "Chennai" },
	{ name: "Madras Christian College (MCC)", city: "Chennai" },
	{ name: "Indian Institute of Technology Madras (IIT Madras)", city: "Chennai" },
	{ name: "Anna University", city: "Chennai" },
	{ name: "Christ University", city: "Bengaluru" },
	{ name: "St. Joseph's University", city: "Bengaluru" },
	{ name: "Osmania University", city: "Hyderabad" },
	{ name: "Panjab University", city: "Chandigarh" },
	{ name: "Gujarat University", city: "Ahmedabad" },
];

export const SLUG_REGEX = /^[a-z0-9_-]{3,40}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_REGEX = /^\d{10}$/;

export const SCHEMA_STATEMENTS = [
	`CREATE TABLE IF NOT EXISTS groups (
		slug TEXT PRIMARY KEY,
		group_name TEXT NOT NULL,
		primary_college TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'INCOMPLETE',
		member_count INTEGER NOT NULL DEFAULT 1,
		captain_email TEXT NOT NULL,
		created_at TEXT NOT NULL,
		completed_at TEXT NOT NULL DEFAULT '',
		crm_synced TEXT NOT NULL DEFAULT 'PENDING',
		competition_stage TEXT NOT NULL DEFAULT 'Registered',
		phase2_group TEXT NOT NULL DEFAULT '',
		phase1_score REAL
	)`,
	`CREATE TABLE IF NOT EXISTS members (
		email TEXT PRIMARY KEY,
		group_slug TEXT NOT NULL DEFAULT '',
		role TEXT NOT NULL,
		full_name TEXT NOT NULL,
		phone TEXT NOT NULL,
		college TEXT NOT NULL,
		course TEXT NOT NULL DEFAULT '',
		stream TEXT NOT NULL,
		year TEXT NOT NULL,
		joined_at TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_members_group_slug ON members(group_slug)`,
	`CREATE INDEX IF NOT EXISTS idx_members_phone ON members(phone)`,
	`CREATE TABLE IF NOT EXISTS colleges (
		name TEXT PRIMARY KEY,
		city TEXT NOT NULL DEFAULT ''
	)`,
];
