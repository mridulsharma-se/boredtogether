import { defineConfig } from "@playwright/test";
export default defineConfig({
 testDir:"./tests", testMatch:"**/*.spec.ts", timeout:90000, workers:1,
 use:{actionTimeout:12000,navigationTimeout:20000,baseURL:"http://127.0.0.1:43659",headless:true,launchOptions:process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}},
 webServer:{command:"npm run dev",url:"http://127.0.0.1:43659/health",reuseExistingServer:false,timeout:60000,
  // Test clients can supply separate IPs so the full suite does not trip the real per-IP session limit.
  env:{PORT:"43659",NODE_ENV:"development",NEXT_TELEMETRY_DISABLED:"1",SESSION_SECRET:"e2e-test-secret-".repeat(4),DATABASE_URL:"",PUBLIC_ORIGIN:"",TRUST_PROXY:"1"}}
});
