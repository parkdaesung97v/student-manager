// 화면에 그대로 보여줄 수 있는 "사람 말" 에러입니다.
// status: HTTP 번호 (400=입력이 이상함, 404=없음, 429=하루 사용 횟수 초과, 502=외부 AI 문제)
// code: "server_config"면 서버 설정이 덜 된 것입니다.
export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
