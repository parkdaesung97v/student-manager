// 관리자 비밀번호 확인. 진짜 비밀번호는 env.ADMIN_PASSWORD 에 있고 코드에는 없습니다.
//   배포 서버: npx wrangler secret put ADMIN_PASSWORD
//   내 PC 시험: .dev.vars 파일 (GitHub에 안 올라감)
import { ApiError } from "./errors.js";

async function fingerprint(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

// 걸리는 시간으로 비밀번호를 짐작하지 못하게, 지문으로 길이를 맞춰 끝까지 비교합니다.
async function matches(given, expected) {
  const a = await fingerprint(given);
  const b = await fingerprint(expected);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function expectedPassword(env) {
  const pw = typeof env.ADMIN_PASSWORD === "string" ? env.ADMIN_PASSWORD.trim() : "";
  if (pw === "") {
    // 비밀번호가 비어 있으면 아무도 못 들어오게 막습니다.
    console.error("ADMIN_PASSWORD가 설정되지 않았습니다.");
    throw new ApiError(500, "서버 설정이 아직 끝나지 않았어요. 관리자 비밀번호를 먼저 등록해주세요", "server_config");
  }
  return pw;
}

const WRONG = "비밀번호가 맞지 않아요. 다시 입력해주세요";

export async function checkLogin(given, env) {
  const expected = expectedPassword(env);
  const text = typeof given === "string" ? given.trim() : "";
  if (text === "" || !(await matches(text, expected))) throw new ApiError(401, WRONG, "auth");
}

// 로그인 말고 모든 /api/ 요청: Authorization 머리에 실린 비밀번호를 확인합니다.
export async function requireAuth(request, env) {
  const expected = expectedPassword(env);
  const m = (request.headers.get("Authorization") ?? "").match(/^Bearer (.+)$/);
  if (!m) throw new ApiError(401, WRONG, "auth");
  let given;
  try {
    given = decodeURIComponent(m[1]).trim(); // 화면이 encodeURIComponent로 보냄 (한글 비밀번호 대비)
  } catch {
    throw new ApiError(401, WRONG, "auth");
  }
  if (given === "" || !(await matches(given, expected))) throw new ApiError(401, WRONG, "auth");
}
