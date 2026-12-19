import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "outsmart-nextias",
		compatibilityDate: "2026-12-17",
		compatibilityFlags: ["nodejs_compat"],
		workersDev: true,
		observability: {
			enabled: true,
			logs: { enabled: true, headSamplingRate: 1 },
			traces: { enabled: true, headSamplingRate: 0.1 },
		},
		entrypoint,
		env: {
			DB: bindings.d1({ name: "outsmart-db" }),
			KV: bindings.kv(),
			PROGRAM_NAME: bindings.text("OUT Smart — Quiz by NEXT IAS"),
			PROGRAM_TAGLINE: bindings.text("Where Raw Talent Meets Its True Potential."),
			PHASE_1_DATETIME_ISO: bindings.text("2027-01-31T11:30:00+05:30"),
			NEXTIAS_REFERENCE_URL: bindings.text("https://www.nextias.com/lp/anubhav-prelims"),
			NEXTIAS_LOGO_URL: bindings.text("https://cdnstatic.nextias.com/cdn-cgi/image/format=auto/assets/images/logo/next-ias.png"),
			SMS_API_URL: bindings.text("https://msg.mobizotech.com/V2/http-api-post.php"),
			SMS_SENDER_ID: bindings.text(""),
			SMS_PE_ID: bindings.text(""),
			SMS_TEMPLATE_ID: bindings.text(""),
			SMS_OTP_TEMPLATE: bindings.text("Your OTP for OUTSMART - Quiz by NEXT IAS is {OTP}. Valid for 10 minutes."),
			OTP_DEMO_MODE: bindings.text("true"),
			ZOHO_WEBHOOK_URL: bindings.text(""),
			EMAIL_FROM: bindings.text("OUT Smart <onboarding@resend.dev>"),
			ADMIN_PASSCODE: bindings.secret(),
			SMS_API_KEY: bindings.secret(),
			EMAIL_API_KEY: bindings.secret(),
		},
	},
});
