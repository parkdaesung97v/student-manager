-- AI 안내문을 하루에 몇 번 만들었는지 (한국 날짜마다 한 줄). 새벽 초기화 때 지우지 않습니다.
CREATE TABLE IF NOT EXISTS ai_usage (
  day   TEXT PRIMARY KEY,   -- YYYY-MM-DD (한국 시간)
  count INTEGER NOT NULL
);
