// Google Gemini API로 안내문 초안을 받아옵니다. (무료 버전)
// 키는 env.GEMINI_API_KEY (wrangler secret). 코드와 로그에는 절대 남기지 않습니다.
// 개인정보 보호: AI에게는 강좌명, 기간, 안내 종류, 인원 수만 보냅니다. 이름과 연락처는 보내지 않습니다.
import { ApiError } from "./errors.js";

const KIND_GUIDE = {
  start: "개강 안내: 곧 시작하는 강좌를 알리고, 시작일과 준비할 것, 문의 방법을 안내합니다.",
  remind: "출석 독려: 최근 출석이 줄어든 수강생에게 보내는 글입니다. 혼내지 않고 따뜻하게 응원하며, 못 나오는 사정이 있으면 알려 달라고 합니다. 이름 자리에는 [이름]이라고 씁니다.",
  finish: "수료 안내: 수고했다는 인사와 함께 수료를 축하하고, 수료증 안내와 이후 문의 방법을 알립니다.",
};

function buildPrompt(course, kind) {
  return [
    "너는 교육기관 담당자를 돕는 글쓰기 도우미야.",
    "수강생에게 보낼 문자메시지 초안을 한국어로 한 편만 써줘.",
    "",
    `[강좌] ${course.name}`,
    `[기간] ${course.start_date} ~ ${course.end_date}`,
    `[안내 종류] ${KIND_GUIDE[kind]}`,
    "",
    "규칙:",
    "- 존댓말로 정중하고 친절하게, 300자 안쪽으로 짧게 쓴다.",
    "- 모르는 내용(장소, 시간, 전화번호, 담당자 이름 등)은 지어내지 말고 [장소], [시간], [연락처], [담당자]처럼 대괄호 자리표시로 남긴다.",
    "- 제목, 설명, 따옴표, 마크다운 없이 문자 본문만 출력한다.",
  ].join("\n");
}

export async function writeNotice(env, course, kind) {
  const key = typeof env.GEMINI_API_KEY === "string" ? env.GEMINI_API_KEY.trim() : "";
  if (key === "") {
    console.error("GEMINI_API_KEY가 설정되지 않았습니다.");
    throw new ApiError(500, "AI 설정이 아직 끝나지 않았어요. Gemini API 키를 먼저 등록해주세요", "server_config");
  }
  const model = env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(course, kind) }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 1024, thinkingConfig: { thinkingBudget: 0 } },
      }),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new ApiError(502, "AI 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해주세요");
  }

  if (!res.ok) {
    console.error("Gemini 응답 오류 status:", res.status); // 키가 들어갈 수 있는 내용은 기록하지 않음
    if (res.status === 429) throw new ApiError(502, "AI 무료 사용량을 잠시 넘었어요. 1분 뒤 다시 시도해주세요");
    if (res.status === 400 || res.status === 403) {
      throw new ApiError(502, "AI 키가 올바르지 않거나 사용 권한이 없어요. 키를 다시 확인해주세요");
    }
    throw new ApiError(502, "AI가 지금 답하지 못했어요. 잠시 뒤 다시 시도해주세요");
  }

  const data = await res.json().catch(() => null);
  const out = (data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
  if (out === "") throw new ApiError(502, "AI가 안내문을 만들지 못했어요. 다시 시도해주세요");
  return out;
}
