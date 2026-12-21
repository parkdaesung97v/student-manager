// 요청이 들어올 때마다 가장 먼저 실행되는 곳입니다.
// env.DB(D1), env.ASSETS(화면 파일)는 wrangler.jsonc에서, ADMIN_PASSWORD와 GEMINI_API_KEY는 secret에서 옵니다.
import { handleApi } from "./api.js";
import { ApiError } from "./errors.js";

const NO_STORE = { "Cache-Control": "no-store" };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // /api/ 가 아니면 화면 파일(public 폴더)을 보여줍니다.
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    try {
      return await handleApi(request, env, url);
    } catch (e) {
      if (e instanceof ApiError) {
        const body = e.code ? { error: e.message, code: e.code } : { error: e.message };
        return Response.json(body, { status: e.status, headers: NO_STORE });
      }
      // 예상 못 한 오류: 자세한 내용은 로그에만, 화면에는 쉬운 말만 보냅니다.
      console.error("예상 못 한 오류:", e);
      return Response.json({ error: "잠시 문제가 생겼어요. 조금 뒤에 다시 시도해주세요" }, { status: 500, headers: NO_STORE });
    }
  },
};
