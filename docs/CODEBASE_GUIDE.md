# 하루를 담다 코드 안내서

다른 개발자나 AI가 현재 코드를 처음 열었을 때 기능 위치와 안전 경계를 빠르게 찾기 위한 문서다. 현재 실행 코드가 기준이며, 과거 대화나 완료 보고는 참고 자료일 뿐이다.

## 실행 구조

- `index.html`: 로그인 뒤 사용하는 단일 페이지 앱의 화면 구조와 스크립트 로딩 순서
- `js/app.js`: 인증 이후 화면 전환, 상태, 이벤트 연결, 페이지 렌더링을 조합하는 메인 컨트롤러
- `js/db.js`: Supabase 인증 사용자 데이터의 조회·저장·검증 경계. 모든 개인 데이터 요청은 `user_id`로 소유자를 제한한다.
- `js/*-ui.js`: 예산, 정기 거래, 운동처럼 독립적인 상태와 상호작용이 큰 기능
- `assets/styles.css`: 공통·기존 스타일
- `assets/light-theme.css`: 밝은 테마 보정
- `assets/today-stitch.css`: 승인된 오늘 페이지 시안
- `assets/calendar-stitch.css`: 승인된 캘린더 페이지 Stitch 시안과 모바일 레이아웃
- `sw.js`: 오프라인 셸 캐시. 배포 자산 URL이 바뀌면 캐시 이름과 목록도 함께 갱신한다.
- `scripts/build-web.mjs`: GitHub Pages와 Capacitor가 공유하는 `dist/` 정적 번들 생성
- `android/`: Capacitor Android 네이티브 프로젝트
- `supabase/`: 스키마 마이그레이션, RLS/RPC, Edge Function
- `tests/`: 브라우저 전체 자동화가 아닌 계약·동작·로컬 DB 중심 회귀 검사

## 기능별 위치

| 기능 | UI/로직 | 저장·서버 | 주요 검사 |
| --- | --- | --- | --- |
| 민감정보 동의 | `js/sensitive-consent-ui.js`(창), `js/app.js`·`js/workout-ui.js`(저장 전 확인) | `js/db.js` `setSensitiveConsent`, `profiles.sensitive_consent` | `tests/sensitive-consent-behavior.mjs` |
| 확인 창 | `js/confirm-ui.js`(창), `js/app.js`·`js/workout-ui.js`(호출) | 없음 | `tests/confirm-ui-behavior.mjs` |
| 로그인·가입·공간 만들기·비밀번호 재설정 | `js/auth-ui.js`(화면 단계·오류 문구·다시 보내기), `js/app.js`(앱 진입·게스트 시작), `js/reset-password.js`, `assets/auth-stitch.css` | `js/db.js`, Supabase Auth | `tests/auth-stitch-contract.mjs`, `tests/signup-otp-contract.mjs`, `tests/auth-recovery-contract.mjs`, `tests/guest-auth-contract.mjs` |
| 링크로 여는 공개 프로필·계정 삭제 | `public.html`, `js/public.js`, `delete-account.html`, `js/delete-account.js`, `assets/public-stitch.css` | 공개 프로필 RPC, `supabase/functions/delete-account` | `tests/public-pages-behavior.mjs` |
| 오늘·캘린더·기록·일기·독서록·아이디어·광장·설정 | `index.html`, `js/app.js` | `js/db.js`, `js/storage.js` | `tests/navigation-smoke.mjs`, 기능별 contract 테스트 |
| 아이디어 | `js/idea-ui.js`(카드·빈 화면·사진 칸), `js/app.js`(쓰기·수정 흐름), `assets/idea-stitch.css` | `js/db.js`, `js/storage.js`의 `uploadIdeaImages` | `tests/idea-stitch-contract.mjs`, `tests/idea-edit-contract.mjs` |
| 월 예산 | `js/budget-ui.js`, `assets/budget.css` | `js/db.js`, 예산 마이그레이션 | `tests/monthly-budget-behavior.mjs`, `tests/budget-ui-behavior.mjs` |
| 정기 수입·지출 | `js/recurring-ui.js`, `assets/recurring.css` | `js/db.js`, Supabase 스케줄/RPC | `tests/recurring-ui-behavior.mjs`, 관련 DB 테스트 |
| 작성 양식 | `js/writing-templates.js`, `assets/writing-templates.css` | 본문·임시저장은 기존 기록 흐름 사용 | `tests/writing-templates-behavior.mjs` |
| 운동·단백질 | `js/workout-ui.js`, `assets/workout.css` | `js/db.js`, 운동 마이그레이션 | `tests/workout-contract.mjs`, `tests/workout-db-behavior.mjs` |
| 하루 쉼터·칭호 | `js/shelter-ui.js`(게임·순위·결과·칭호 이름), `assets/shelter-stitch.css`(1 to 25 화면), `assets/shelter.css`(다른 화면의 칭호 배지) | `js/db.js`, `step26`·`step27` 마이그레이션 | `tests/shelter-contract.mjs`, `tests/shelter-db-behavior.mjs` |
| 광장 창(공유·이용 전 확인·신고) | `js/square-dialogs-ui.js`, `index.html`, `assets/square-stitch.css` | `js/db.js`, `js/storage.js`, `step41_square_private_meta.sql` | `tests/square-dialogs-behavior.mjs`, `tests/square-private-meta-db-behavior.mjs` |
| 하루 쉼터·검 강화 | `js/forge-ui.js`, `js/forge-stages.js`(0~30강 이름·설명·그림), `assets/forge/*.webp`, `assets/forge-stitch.css`, `assets/forge.css`(광장 카드·칭호) | `js/db.js`, `step29`~`20261104223000_step32_forge_appraisal_cleanup.sql` | `tests/forge-contract.mjs`, `tests/forge-ui-behavior.mjs`, `tests/forge-db-behavior.mjs` |
| 프로필 테두리 | `js/avatar-frame.js`, `assets/avatar-frame.css`, `assets/profile-frames/` | 프로필 색상 필드 | `tests/avatar-frame-*.mjs` |
| 운영자 웹 | `admin.html`, `js/admin.js`, `js/admin-data.js`(신고 사유·이메일 문구), `assets/admin.css` | 운영자 RPC(step46)/Edge Function `operator-account`. 권한표는 `docs/OPERATOR_SETUP.md` | 운영자 전용 테스트 |

## 데이터 흐름

1. `index.html`이 Supabase SDK와 `js/config.js`를 먼저 로드한다.
2. `js/db.js`가 세션을 확인하고 `window.LabDB` API를 제공한다.
3. 독립 UI 모듈이 `LabDB`를 주입받아 저장·조회를 요청한다.
4. `js/app.js`가 인증 상태와 현재 페이지를 기준으로 필요한 모듈을 렌더링한다.
5. 사진·문서는 `js/storage.js`가 Storage 경로와 공개 범위를 관리한다.

## 반드시 유지할 호환 규칙

- 신규 시작 잔액 입력은 제거됐지만 과거 `balance` 거래는 조회·검색·집계 호환을 위해 남아 있다. 사용자 데이터 마이그레이션 없이 관련 코드를 삭제하면 안 된다.
- 개인 기록 원본은 운영자에게도 공개하지 않는다. 광장 공유 사본, 신고, 문의만 운영 범위다.
- 월 예산은 월별 기록을 보존하고 다음 달 기본값만 이어받는다. 지출 사용액은 실제 거래에서 계산한다.
- 정기 거래 설정 변경은 이미 생성된 과거 거래를 수정하지 않는다. 서버 측 중복 키와 실행 로그를 보존한다.
- 작성 양식은 편집 가능한 일반 텍스트를 삽입하며 기존 본문을 덮어쓰지 않는다.
- 프로필 테두리 등급은 현재 결제 권한이 아니라 테스트용 선택 상태다. 실제 상품 결제와 연결됐다고 표현하지 않는다.
- 하루 쉼터 칭호는 게임 직후 지급하지 않는다. 닫힌 주차를 `step27` 정산 함수가 처리하며, 주간 랭커 칭호는 회수·재지급하고 티어 칭호는 영구 유지한다.
- 검 강화의 재화·행동력·확률 판정·판매·명예의 전당·광장 발행은 `step31`~`step35`의 원자적 RPC로만 처리한다. 풀무 기운은 빈 모루에 새 고철검을 꺼낼 때만 사용하고 강화에는 쓰지 않는다. 화면의 검 이름과 그림은 저장된 `sword_name`(옛 이름)이 아니라 단계 번호로 `js/forge-stages.js`에서 찾으며, 원본 자료는 `docs/forge/stages.json`이다. 강화 판정은 성공/유지/파괴만 있으며 단계 하락을 다시 추가하지 않는다. 감정가에는 타이밍 보너스를 합산하지 않으며 광장 발행은 사용자가 감정서 또는 20강 이상 부고 버튼을 누른 경우에만 `forge` 전용 피드에 공개한다.
- 오늘 화면 블록 설정은 `#page-today-settings`에서만 편집하며 `quote/events/todos/habits/protein/budget/records` 7개 ID를 계정의 `profiles.today_layout`에 저장한다. 기존 `quick_record/finance_entry/finance_budget` 값은 `step36` 정규화 함수가 새 ID로 변환한다.
- 캘린더 화면은 `#page-calendar .stitch-calendar-canvas`와 `assets/calendar-stitch.css`가 디자인 기준이다. 캘린더 활성 중 글로벌 상단바를 숨기고, 일정 배지는 날짜 셀 안에서만 독립적으로 렌더링한다. 일정·공휴일·습관 데이터는 기존 `Cal`/`DB` 흐름을 유지하며, 요일 선택기 `#habitWeekdayPicker`는 HTML에 한 번만 둔다.
- 후원 혜택은 클라이언트 표시만으로 판단하지 않는다. `step36`의 `support_entitlements`와 프로필 검증 트리거가 테두리·무지개 색상 권한을 강제하며, 일반 사용자는 후원 누적액과 서약서 행을 직접 수정할 수 없다. 실제 결제 연결은 별도 승인 전까지 비활성 상태다.

## 제거된 기능과 자산

- 오늘 페이지의 `1년 전 오늘` 카드는 사용자 결정으로 제거됐다. 대시보드도 더 이상 1년 전 기록을 조회하지 않는다.
- 프로필 테두리는 현재 `ribbon-v3.png`, `blossom-v5.png`, `crown-v3.png`만 사용한다. 이전 시안 파일은 Git 기록에서 확인할 수 있다.

## 안전한 변경 순서

1. 변경 전 관련 HTML, UI 모듈, `js/db.js`, 테스트를 함께 읽는다.
2. 사용자 관점 완료 조건과 저장/조회/오류 상태를 정한다.
3. 작은 범위로 구현하고 관련 테스트와 `node --check`를 실행한다.
4. `pnpm run build:web`으로 `dist/` 생성 여부를 확인한다.
5. DB 변경은 별도 마이그레이션 적용 상태를 명시한다.
6. 배포 후 GitHub Pages 빌드 완료와 원격 자산 내용을 확인한다.

## 현재 검증 경계

정적·로컬 DB 테스트 통과는 실제 Supabase, 로그인 브라우저, Android 기기 검증과 다르다. 결과 보고에는 각각을 구분하고, 수행하지 않은 검사를 완료로 적지 않는다.
