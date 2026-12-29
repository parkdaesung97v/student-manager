// Google Gemini API로 안내문 초안을 받아옵니다. (무료 버전)
// 키는 env.GEMINI_API_KEY (wrangler secret). 코드와 로그에는 절대 남기지 않습니다.
// 개인정보 보호: AI에게는 강좌명, 기간, 안내 종류만 보냅니다. (인원 수도 보내지 않습니다) 이름과 연락처는 보내지 않습니다.
import { ApiError } from "./errors.js";

const KIND_GUIDE = {
  start: "개강 안내: 곧 시작하는 강좌를 알리고, 시작일과 문의 방법을 안내합니다.",
  remind: "출석 독려: 최근 출석이 줄어든 수강생에게 보내는 글입니다. 혼내지 않고 따뜻하게 응원하며, 못 나오는 사정이 있으면 알려 달라고 합니다. 이름 자리에는 [이름]이라고 씁니다.",
  finish: "수료 안내: 수고했다는 인사와 함께 수료를 축하하고, 이후 문의 방법을 알립니다.",
};

function buildPrompt(course, kind) {
  return [
    "너는 교육기관 담당자를 돕는 글쓰기 도우미야.",
    "수강생에게 보낼 문자메시지 초안을 한국어로 한 편만 써줘.",
    "",
    `강좌명: ${course.name}`,
    `기간: ${course.start_date} ~ ${course.end_date}`,
    `안내 종류: ${KIND_GUIDE[kind]}`,
    "",
    "규칙:",
    `- 강좌명은 "${course.name}"라고 본문에 그대로 써 넣는다. [강좌]처럼 대괄호로 비워 두지 않는다.`,
    "- 전달받은 강좌명과 날짜만 사실로 쓰고, 준비물·장소·시간·비용·혜택은 쓰지 말 것.",
    "- 이메일·문자 발송, 수료증 발급, 별도 안내처럼 전달받지 않은 절차나 약속도 지어내지 말 것.",
    "- 존댓말로 정중하고 친절하게, 300자 안쪽으로 짧게 쓴다.",
    "- 대괄호 빈칸은 [이름], [담당자], [연락처] 세 개만 쓸 수 있다. 이 세 개 말고 [시간], [장소], [날짜] 같은 다른 빈칸은 절대 만들지 않는다.",
    "- 시간, 장소처럼 모르는 내용은 지어내지 말고, 그 내용을 아예 언급하지 않는 문장으로 쓴다.",
    "- 제목, 설명, 따옴표, 마크다운 없이 문자 본문만 출력한다.",
  ].join("\n");
}

// Gemini 오류를 화면에 보여줄 짧은 이유로 바꿉니다. (키 값은 절대 들어가지 않음)
function explain(status, kind, message) {
  const text = String(message).toLowerCase();
  if (status === 429 || kind === "RESOURCE_EXHAUSTED") return "무료 사용량을 넘었어요. 잠시 뒤 다시 시도해주세요 (Gemini 429)";
  if (text.includes("api key") || kind === "UNAUTHENTICATED" || status === 401) return "API 키가 올바르지 않아요. 키를 다시 등록해주세요 (Gemini " + status + ")";
  if (status === 403 || kind === "PERMISSION_DENIED") return "API 키에 사용 권한이 없어요. 키를 확인해주세요 (Gemini 403)";
  if (status === 404 || kind === "NOT_FOUND") return "모델 이름을 찾을 수 없어요. 설정의 모델 이름을 확인해주세요 (Gemini 404)";
  if (status === 400) return "AI 요청 형식에 문제가 있어요. 만든 사람에게 알려주세요 (Gemini 400)";
  if (status >= 500) return "Gemini 서버가 잠시 불안정해요. 잠시 뒤 다시 시도해주세요 (Gemini " + status + ")";
  return "AI가 지금 답하지 못했어요 (Gemini " + status + ")";
}

export async function writeNotice(env, course, kind) {
  const key = typeof env.GEMINI_API_KEY === "string" ? env.GEMINI_API_KEY.trim() : "";
  if (key === "") {
    console.error("GEMINI_API_KEY가 설정되지 않았습니다.");
    throw new ApiError(500, "AI 설정이 아직 끝나지 않았어요. Gemini API 키를 먼저 등록해주세요", "server_config");
  }
  const model = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const send = () => fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildPrompt(course, kind) }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },
    }),
    signal: AbortSignal.timeout(20000),
  });

  let res;
  try {
    res = await send();
    // 503(Gemini 서버가 바쁨)이면 잠깐 기다렸다가 딱 한 번만 다시 요청합니다.
    if (res.status === 503) {
      console.error("Gemini 503: 1.5초 뒤 한 번 더 요청합니다");
      await new Promise((r) => setTimeout(r, 1500));
      res = await send();
    }
  } catch {
    throw new ApiError(502, "AI 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해주세요");
  }

  if (!res.ok) {
    // Gemini가 돌려준 오류 내용을 읽어 로그에 남깁니다. (키 값은 지우고 기록)
    const raw = await res.text().catch(() => "");
    let info = {};
    try { info = JSON.parse(raw)?.error ?? {}; } catch { /* JSON이 아니면 빈 값 */ }
    const detail = String(info.message ?? raw).split(key).join("[키 숨김]").slice(0, 500);
    console.error(`Gemini 오류: 상태코드=${res.status} 종류=${info.status ?? "-"} 모델=${model} 메시지=${detail}`);
    throw new ApiError(502, explain(res.status, info.status, detail));
  }

  const data = await res.json().catch(() => null);
  const out = (data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
  if (out === "") throw new ApiError(502, "AI가 안내문을 만들지 못했어요. 다시 시도해주세요");
  // 혹시 AI가 그래도 [강좌]를 비워 두면 실제 강좌명으로 바꿉니다.
  const cleaned = dropUnknownBlanks(out.replace(/\[강좌명?\]/g, () => course.name));
  if (cleaned === "") throw new ApiError(502, "AI가 쓸 만한 안내문을 만들지 못했어요. 다시 시도해주세요");
  return cleaned;
}

// 허용한 빈칸 세 개([이름], [담당자], [연락처])만 남깁니다.
// 그 밖의 [ ] 빈칸이 들어 있는 문장은 통째로 뺍니다. (줄은 그대로 두고, 줄 안의 문장 단위로 판단)
const ALLOWED_BLANKS = new Set(["이름", "담당자", "연락처"]);

function dropUnknownBlanks(text) {
  const hasBadBlank = (s) => [...s.matchAll(/\[([^\]]*)\]/g)].some((m) => !ALLOWED_BLANKS.has(m[1].trim()));
  const lines = text.split("\n").map((line) => {
    const sentences = line.match(/[^.!?]+[.!?]*\s*/g) ?? [line];
    return sentences.filter((s) => !hasBadBlank(s)).join("").trimEnd();
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
