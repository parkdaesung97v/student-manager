// 입력값 검사. 문제가 있으면 사람이 읽을 수 있는 말로 400 에러를 냅니다.
import { ApiError } from "./errors.js";

export const STATUSES = ["수강중", "수료", "중도포기"];
export const NOTICE_KINDS = ["start", "remind", "finish"];

const bad = (msg) => new ApiError(400, msg);

function text(value, label, max) {
  const s = typeof value === "string" ? value.trim() : "";
  if (s === "") throw bad(`${label}을(를) 입력해주세요`);
  if (s.length > max) throw bad(`${label}은(는) ${max}자 이하로 입력해주세요`);
  return s;
}

export function parseDate(value, label = "날짜") {
  const s = typeof value === "string" ? value : "";
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    throw bad(`${label}을(를) 올바르게 입력해주세요`);
  }
  return s;
}

export function parseId(value, label = "항목") {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw bad(`${label}을(를) 선택해주세요`);
  return n;
}

export function parseCourse(body) {
  const name = text(body?.name, "강좌명", 50);
  const start = parseDate(body?.start_date, "시작일");
  const end = parseDate(body?.end_date, "종료일");
  if (start > end) throw bad("종료일은 시작일보다 빠를 수 없어요");
  return { name, start_date: start, end_date: end };
}

// 전화번호를 숫자만 뽑아 010-1234-5678 모양으로 맞춥니다.
export function formatPhone(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!/^01[016789]\d{7,8}$/.test(digits)) throw bad("연락처를 올바르게 입력해주세요 (예: 010-1234-5678)");
  const tail = digits.slice(-4);
  const mid = digits.slice(3, -4);
  return `${digits.slice(0, 3)}-${mid}-${tail}`;
}

// 목록 화면용: 가운데 번호를 가립니다. 010-1234-5678 -> 010-****-5678
export function maskPhone(phone) {
  const parts = String(phone).split("-");
  if (parts.length !== 3) return "***";
  return `${parts[0]}-****-${parts[2]}`;
}

export function parseStudent(body) {
  const status = body?.status;
  if (!STATUSES.includes(status)) throw bad("상태를 선택해주세요");
  return {
    name: text(body?.name, "이름", 30),
    phone: formatPhone(body?.phone),
    course_id: parseId(body?.course_id, "강좌"),
    status,
  };
}
