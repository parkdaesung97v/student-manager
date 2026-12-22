# 수강생 관리 + AI 안내문 작성

교육기관 담당자 한 명이 쓰는 미니 웹앱입니다.

## 만든 이유
교육기관에서는 수강생 명단 정리, 출석 체크, 안내 문자 작성 같은 일이 매 기수마다 반복됩니다.
이 반복 업무를 줄이려고 만들었습니다. 특히 안내 문자는 AI가 초안을 써 주고, 담당자가 고쳐서 쓰도록 했습니다.

## 기능
- 강좌 등록과 목록 (강좌명, 기간)
- 수강생 등록, 수정, 삭제 (이름, 연락처, 강좌, 상태: 수강중 / 수료 / 중도포기)
- 날짜별 출석 체크와 수강생별 출석률 표시
- AI 안내문 작성: 개강 안내, 출석 독려, 수료 안내 중 고르면 Gemini가 문자 초안을 작성
  - 출석 독려는 출석률 70% 미만 수강생 목록을 함께 보여줌
  - 화면에서 고칠 수 있고 복사 버튼 제공 (실제 문자 발송은 하지 않음)
- 로그인 없이 주소를 열면 바로 사용 (목록에서는 연락처 가운데를 가려서 표시, 010-****-1234)
  - 실제 서비스라면 관리자 로그인이 필요하지만 포트폴리오라서 뺐습니다
- 매일 한국 시간 새벽 4시에 샘플 데이터로 초기화 (출석 날짜는 최근 평일 10일)
- AI 안내문은 모두 합쳐 하루 50번까지 (한국 시간 기준)
- 샘플 데이터는 모두 가짜입니다 (강좌 2개, 수강생 10명, 2주치 출석)

## 사용 기술
- Cloudflare Workers (서버), Cloudflare D1 (데이터베이스)
- Google Gemini API 무료 버전 (AI 안내문)
- HTML / CSS / JavaScript (프레임워크 없음)

## 보안 메모
- Gemini API 키는 코드에 없고 Workers secret에만 있습니다.
- AI에게는 강좌명, 기간, 안내 종류만 보냅니다. 수강생 이름과 연락처는 보내지 않습니다.

## 배포 주소
https://student-manager.qkreotjd97v.workers.dev

## 직접 실행하기
```
npm install
npx wrangler d1 migrations apply student-manager-db --remote
npx wrangler d1 execute student-manager-db --remote --file=seed.sql
npx wrangler secret put GEMINI_API_KEY
npm run deploy
```
내 PC에서 시험하려면 `.dev.vars.example`을 `.dev.vars`로 복사해 값을 채우고 `npm run dev`를 실행합니다.

## AI로 만들었습니다
이 프로젝트는 AI(Claude Code)로 만들었습니다.
