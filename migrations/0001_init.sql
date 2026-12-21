-- 테이블 3개: 강좌, 수강생, 출석

-- 강좌: 강좌 하나에 줄 하나
CREATE TABLE IF NOT EXISTS courses (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,   -- 강좌명
  start_date TEXT NOT NULL,   -- 시작일 (YYYY-MM-DD)
  end_date   TEXT NOT NULL    -- 종료일 (YYYY-MM-DD)
);

-- 수강생: 강좌가 지워지면 수강생도 같이 지워짐
CREATE TABLE IF NOT EXISTS students (
  id        INTEGER PRIMARY KEY,
  name      TEXT NOT NULL,
  phone     TEXT NOT NULL,    -- 010-1234-5678 형태로 저장 (화면 목록에서는 가운데를 가려서 보여줌)
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  status    TEXT NOT NULL CHECK (status IN ('수강중', '수료', '중도포기'))
);

-- 출석: 수강생 + 날짜 하나에 줄 하나. present 1=출석, 0=결석
CREATE TABLE IF NOT EXISTS attendance (
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date       TEXT NOT NULL,
  present    INTEGER NOT NULL CHECK (present IN (0, 1)),
  PRIMARY KEY (student_id, date)
);

CREATE INDEX IF NOT EXISTS idx_students_course ON students(course_id);
