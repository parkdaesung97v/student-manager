// 데이터베이스를 샘플 데이터(가짜)로 되돌리는 곳입니다. seed.sql과 같은 내용이고, 날짜만 오늘 기준으로 계산합니다.

const COURSES = [
  // days = 시작일부터 종료일까지의 날짜 수
  { id: 1, name: "웹 프로그래밍 기초", days: 53 },
  { id: 2, name: "데이터 분석 입문", days: 46 },
];

// [번호, 이름, 연락처, 강좌, 상태, 출석(왼쪽이 가장 오래된 날, 1=출석 0=결석)]
const STUDENTS = [
  [1, "김서윤", "010-5550-0101", 1, "수강중", "1111111111"],
  [2, "이도현", "010-5550-0102", 1, "수강중", "1111110110"],
  [3, "박지우", "010-5550-0103", 1, "수강중", "1001001100"],
  [4, "최민준", "010-5550-0104", 1, "수강중", "1101111111"],
  [5, "정하은", "010-5550-0105", 1, "중도포기", "1111000000"],
  [6, "강예준", "010-5550-0201", 2, "수강중", "1111111101"],
  [7, "조수아", "010-5550-0202", 2, "수강중", "1011011011"],
  [8, "윤지호", "010-5550-0203", 2, "수강중", "0110010011"],
  [9, "임채원", "010-5550-0204", 2, "수강중", "1111111111"],
  [10, "한서준", "010-5550-0205", 2, "수료", "1111111111"],
];

const DAY = 24 * 60 * 60 * 1000;
const KST = 9 * 60 * 60 * 1000; // 한국 시간 = UTC + 9시간
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

// 한국 날짜로 "오늘"보다 앞선 평일(월~금) 10일. 오늘은 수업 전이라 넣지 않습니다. 공휴일은 따지지 않습니다.
export function recentWeekdays(now = Date.now(), count = 10) {
  const days = [];
  let t = now + KST;
  while (days.length < count) {
    t -= DAY;
    const weekday = new Date(t).getUTCDay(); // 0=일, 6=토
    if (weekday !== 0 && weekday !== 6) days.unshift(iso(t));
  }
  return days;
}

export function sampleData(now = Date.now()) {
  const dates = recentWeekdays(now);
  const start = Date.parse(dates[0]);
  return {
    courses: COURSES.map((c) => ({ id: c.id, name: c.name, start_date: dates[0], end_date: iso(start + c.days * DAY) })),
    students: STUDENTS.map(([id, name, phone, course_id, status]) => ({ id, name, phone, course_id, status })),
    attendance: STUDENTS.flatMap(([id, , , , , marks]) =>
      dates.map((date, i) => ({ student_id: id, date, present: Number(marks[i]) }))),
  };
}

// 지우고 다시 넣기를 한 묶음(batch)으로 실행합니다. 중간에 실패하면 전부 취소됩니다.
// 여러 줄은 JSON 한 덩어리로 넘겨서(json_each), 표마다 SQL 한 번이면 되게 했습니다.
export async function resetToSample(env, now = Date.now()) {
  const data = sampleData(now);
  const insert = (table, columns) => env.DB.prepare(
    `INSERT INTO ${table} (${columns.join(", ")})
     SELECT ${columns.map((c) => `json_extract(value, '$.${c}')`).join(", ")} FROM json_each(?)`
  ).bind(JSON.stringify(data[table]));

  await env.DB.batch([
    env.DB.prepare("DELETE FROM attendance"),
    env.DB.prepare("DELETE FROM students"),
    env.DB.prepare("DELETE FROM courses"),
    insert("courses", ["id", "name", "start_date", "end_date"]),
    insert("students", ["id", "name", "phone", "course_id", "status"]),
    insert("attendance", ["student_id", "date", "present"]),
  ]);
}
