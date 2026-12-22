// AI 안내문은 하루 50번까지만. 로그인이 없는 데모라서 무료 사용량을 지키려고 둡니다.
import { ApiError } from "./errors.js";

export const DAILY_AI_LIMIT = 50;

export async function useAiQuota(env, now = Date.now()) {
  const day = new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10); // 한국 날짜
  // 확인과 +1을 SQL 한 번에 합니다. 동시에 여러 명이 눌러도 50번을 넘지 않습니다.
  // 이미 50이면 고치는 줄이 없어서 돌려받는 값이 없습니다.
  const row = await env.DB.prepare(
    `INSERT INTO ai_usage (day, count) VALUES (?, 1)
     ON CONFLICT (day) DO UPDATE SET count = count + 1 WHERE count < ?
     RETURNING count`
  ).bind(day, DAILY_AI_LIMIT).first();
  if (!row) throw new ApiError(429, "오늘 AI 사용 횟수를 모두 썼어요. 내일 다시 시도해주세요.");
}
