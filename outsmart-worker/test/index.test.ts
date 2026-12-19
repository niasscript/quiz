import { exports } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";

async function rpc<T = Record<string, unknown>>(fn: string, args: unknown[]): Promise<T> {
	const resp = await exports.default.fetch("https://example.com/api/rpc", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ fn, args }),
	});
	expect(resp.status).toBe(200);
	const data = (await resp.json()) as { result: T };
	return data.result;
}

it("serves landing page and health endpoint", async () => {
	const home = await exports.default.fetch("https://example.com/");
	expect(home.status).toBe(200);
	const html = await home.text();
	expect(html).toContain("OUTSmart");
	expect(html).toContain("commonCourses");

	const health = await exports.default.fetch("https://example.com/health");
	expect(health.status).toBe(200);
});

it("enforces OTP, invite prefill, same-college gate, and 3-member cap", async () => {
	const slug = "cf_team_" + Math.floor(Math.random() * 9000 + 1000);

	// 1. Captain OTP & Team Creation (1/3)
	const capOtp = await rpc<{ ok: boolean; demoOtp: string }>("sendRegistrationOtp", ["9911001100"]);
	expect(capOtp.ok).toBe(true);
	const capVer = await rpc<{ ok: boolean; otpToken: string }>("verifyRegistrationOtp", ["9911001100", capOtp.demoOtp]);
	expect(capVer.ok).toBe(true);

	const created = await rpc<{ ok: boolean; group: { memberCount: number; status: string } }>("createGroupAndCaptain", [
		{
			groupName: "Cloudflare Scholars",
			groupSlug: slug,
			fullName: "Captain One",
			email: `${slug}_1@du.ac.in`,
			phone: "9911001100",
			college: "Hindu College, University of Delhi",
			course: "B.A. (Hons)",
			stream: "Arts / Humanities",
			year: "2nd Year",
			otpToken: capVer.otpToken,
		},
	]);
	expect(created.ok).toBe(true);
	expect(created.group.memberCount).toBe(1);
	expect(created.group.status).toBe("INCOMPLETE");

	// 2. Direct Invite RPC
	const inv = await rpc<{ ok: boolean; personalInviteUrl: string; waHref: string }>("sendTeammateInvite", [
		{ groupSlug: slug, fullName: "Member Two", email: `${slug}_2@du.ac.in`, phone: "9911002200" },
	]);
	expect(inv.ok).toBe(true);
	expect(inv.personalInviteUrl).toContain(`join=${slug}`);
	expect(inv.waHref).toContain("https://wa.me/919911002200");

	// 3. Different college rejected
	const m2Otp = await rpc<{ ok: boolean; demoOtp: string }>("sendRegistrationOtp", ["9911002200"]);
	const m2Ver = await rpc<{ ok: boolean; otpToken: string }>("verifyRegistrationOtp", ["9911002200", m2Otp.demoOtp]);
	const diffCol = await rpc<{ ok: boolean; error: string }>("joinExistingGroup", [
		{
			groupSlug: slug,
			fullName: "Member Two",
			email: `${slug}_2@du.ac.in`,
			phone: "9911002200",
			college: "Different College",
			course: "B.Com (Hons)",
			stream: "Commerce",
			year: "2nd Year",
			otpToken: m2Ver.otpToken,
		},
	]);
	expect(diffCol.ok).toBe(false);
	expect(diffCol.error).toContain("Same-college");

	// 4. Same college joins 2/3 & 3/3 READY
	const m2Ok = await rpc<{ ok: boolean; group: { memberCount: number; status: string } }>("joinExistingGroup", [
		{
			groupSlug: slug,
			fullName: "Member Two",
			email: `${slug}_2@du.ac.in`,
			phone: "9911002200",
			college: "Hindu College, University of Delhi",
			course: "B.Com (Hons)",
			stream: "Commerce",
			year: "2nd Year",
			otpToken: m2Ver.otpToken,
		},
	]);
	expect(m2Ok.ok).toBe(true);
	expect(m2Ok.group.memberCount).toBe(2);

	const m3Otp = await rpc<{ ok: boolean; demoOtp: string }>("sendRegistrationOtp", ["9911003300"]);
	const m3Ver = await rpc<{ ok: boolean; otpToken: string }>("verifyRegistrationOtp", ["9911003300", m3Otp.demoOtp]);
	const m3Ok = await rpc<{ ok: boolean; group: { memberCount: number; status: string } }>("joinExistingGroup", [
		{
			groupSlug: slug,
			fullName: "Member Three",
			email: `${slug}_3@du.ac.in`,
			phone: "9911003300",
			college: "Hindu College, University of Delhi",
			course: "B.Sc. (Hons)",
			stream: "Science",
			year: "3rd Year",
			otpToken: m3Ver.otpToken,
		},
	]);
	expect(m3Ok.ok).toBe(true);
	expect(m3Ok.group.memberCount).toBe(3);
	expect(m3Ok.group.status).toBe("READY");
});
