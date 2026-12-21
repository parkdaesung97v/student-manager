// 화면에 그대로 보여줄 수 있는 "사람 말" 에러입니다.
// status: HTTP 번호 (400=입력이 이상함, 401=비밀번호 문제, 404=없음, 502=외부 AI 문제)
// code: "auth"면 화면이 로그인 화면으로 돌아가고, "server_config"면 서버 설정이 덜 된 것입니다.
export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
