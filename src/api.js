// /api/ 로 들어온 요청을 처리하는 곳입니다.
import { ApiError } from "./errors.js";
import { checkLogin, requireAuth } from "./auth.js";
import { parseCourse, parseStudent, parseDate, parseId, maskPhone, NOTICE_KINDS } from "./validate.js";
import { writeNotice } from "./gemini.js";

const LOW_RATE = 70; // 출석률이 이 값(%)보다 낮으면 "낮음"

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "보낸 내용을 읽을 수 없어요");
  }
}

// 수강생 + 출석 횟수. 출석률 = 출석한 날 / 그 강좌에서 출석을 체크한 전체 날짜 수
const STATS_SQL = `
  SELECT s.id, s.name, s.phone, s.status, s.course_id, c.name AS course_name,
    (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id AND a.present = 1) AS present_count,
    (SELECT COUNT(DISTINCT a.date) FROM attendance a
       JOIN students t ON t.id = a.student_id WHERE t.course_id = s.course_id) AS total_days
  FROM students s JOIN courses c ON c.id = s.course_id`;

async function loadStats(env, courseId) {
  const stmt = courseId
    ? env.DB.prepare(`${STATS_SQL} WHERE s.course_id = ? ORDER BY s.name`).bind(courseId)
    : env.DB.prepare(`${STATS_SQL} ORDER BY c.id, s.name`);
  const { results } = await stmt.all();
  return results.map((r) => ({
    ...r,
    rate: r.total_days > 0 ? Math.round((r.present_count / r.total_days) * 100) : null,
  }));
}

async function getCourse(env, id) {
  const course = await env.DB.prepare("SELECT * FROM courses WHERE id = ?").bind(id).first();
  if (!course) throw new ApiError(404, "강좌를 찾을 수 없어요");
  return course;
}

// 목록에는 연락처 가운데를 가려서 내보냅니다. 전체 번호는 "수정" 화면에서만 따로 가져갑니다.
function forList(s) {
  const { phone, ...rest } = s;
  return { ...rest, phone_masked: maskPhone(phone) };
}

export async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/login" && method === "POST") {
    const body = await readJson(request);
    await checkLogin(body?.password, env);
    return Response.json({ ok: true });
  }

  await requireAuth(request, env); // 여기부터는 전부 로그인 필요

  // ---- 강좌 ----
  if (path === "/api/courses" && method === "GET") {
    const { results } = await env.DB.prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM students s WHERE s.course_id = c.id) AS student_count
       FROM courses c ORDER BY c.start_date DESC, c.id DESC`
    ).all();
    return Response.json({ courses: results });
  }
  if (path === "/api/courses" && method === "POST") {
    const c = parseCourse(await readJson(request));
    const r = await env.DB.prepare("INSERT INTO courses (name, start_date, end_date) VALUES (?, ?, ?)")
      .bind(c.name, c.start_date, c.end_date).run();
    return Response.json({ id: r.meta.last_row_id }, { status: 201 });
  }

  // ---- 수강생 ----
  if (path === "/api/students" && method === "GET") {
    const courseId = url.searchParams.get("course_id");
    const stats = await loadStats(env, courseId ? parseId(courseId, "강좌") : null);
    return Response.json({ students: stats.map(forList) });
  }
  if (path === "/api/students" && method === "POST") {
    const s = parseStudent(await readJson(request));
    await getCourse(env, s.course_id);
    const r = await env.DB.prepare("INSERT INTO students (name, phone, course_id, status) VALUES (?, ?, ?, ?)")
      .bind(s.name, s.phone, s.course_id, s.status).run();
    return Response.json({ id: r.meta.last_row_id }, { status: 201 });
  }
  const one = path.match(/^\/api\/students\/(\d+)$/);
  if (one) {
    const id = Number(one[1]);
    if (method === "GET") {
      const s = await env.DB.prepare("SELECT id, name, phone, course_id, status FROM students WHERE id = ?").bind(id).first();
      if (!s) throw new ApiError(404, "수강생을 찾을 수 없어요");
      return Response.json({ student: s });
    }
    if (method === "PUT") {
      const s = parseStudent(await readJson(request));
      await getCourse(env, s.course_id);
      const r = await env.DB.prepare("UPDATE students SET name = ?, phone = ?, course_id = ?, status = ? WHERE id = ?")
        .bind(s.name, s.phone, s.course_id, s.status, id).run();
      if (r.meta.changes === 0) throw new ApiError(404, "수강생을 찾을 수 없어요");
      return Response.json({ ok: true });
    }
    if (method === "DELETE") {
      const r = await env.DB.prepare("DELETE FROM students WHERE id = ?").bind(id).run();
      if (r.meta.changes === 0) throw new ApiError(404, "수강생을 찾을 수 없어요");
      return Response.json({ ok: true });
    }
  }

  // ---- 출석 ----
  if (path === "/api/attendance" && method === "GET") {
    const courseId = parseId(url.searchParams.get("course_id"), "강좌");
    const date = parseDate(url.searchParams.get("date"));
    await getCourse(env, courseId);
    const stats = (await loadStats(env, courseId)).filter((s) => s.status === "수강중");
    const { results } = await env.DB.prepare(
      `SELECT a.student_id, a.present FROM attendance a
       JOIN students s ON s.id = a.student_id WHERE s.course_id = ? AND a.date = ?`
    ).bind(courseId, date).all();
    const saved = new Map(results.map((r) => [r.student_id, r.present]));
    return Response.json({
      saved: results.length > 0, // 이 날짜에 이미 체크한 적이 있는지
      students: stats.map((s) => ({
        id: s.id, name: s.name, rate: s.rate,
        present: saved.has(s.id) ? saved.get(s.id) : null, // null = 아직 체크 안 함
      })),
    });
  }
  if (path === "/api/attendance" && method === "PUT") {
    const body = await readJson(request);
    const courseId = parseId(body?.course_id, "강좌");
    const date = parseDate(body?.date);
    const records = Array.isArray(body?.records) ? body.records : [];
    if (records.length === 0 || records.length > 300) throw new ApiError(400, "저장할 출석 내용이 없어요");
    await getCourse(env, courseId);

    const { results } = await env.DB.prepare("SELECT id FROM students WHERE course_id = ?").bind(courseId).all();
    const ids = new Set(results.map((r) => r.id));
    const stmts = records.map((r) => {
      const sid = Number(r?.student_id);
      if (!ids.has(sid)) throw new ApiError(400, "이 강좌의 수강생이 아닌 사람이 섞여 있어요");
      return env.DB.prepare(
        `INSERT INTO attendance (student_id, date, present) VALUES (?, ?, ?)
         ON CONFLICT (student_id, date) DO UPDATE SET present = excluded.present`
      ).bind(sid, date, r.present ? 1 : 0);
    });
    await env.DB.batch(stmts);
    return Response.json({ ok: true });
  }

  // ---- 출석률 낮은 수강생 (출석 독려 안내문 화면용) ----
  if (path === "/api/low-attendance" && method === "GET") {
    const courseId = parseId(url.searchParams.get("course_id"), "강좌");
    await getCourse(env, courseId);
    const low = (await loadStats(env, courseId))
      .filter((s) => s.status === "수강중" && s.rate !== null && s.rate < LOW_RATE)
      .sort((a, b) => a.rate - b.rate)
      .map((s) => ({ id: s.id, name: s.name, rate: s.rate, phone_masked: maskPhone(s.phone) }));
    return Response.json({ threshold: LOW_RATE, students: low });
  }

  // ---- AI 안내문 ----
  if (path === "/api/notice" && method === "POST") {
    const body = await readJson(request);
    const courseId = parseId(body?.course_id, "강좌");
    if (!NOTICE_KINDS.includes(body?.kind)) throw new ApiError(400, "안내 종류를 선택해주세요");
    const course = await getCourse(env, courseId);
    const text = await writeNotice(env, course, body.kind);
    return Response.json({ text });
  }

  throw new ApiError(404, "없는 주소예요");
}
