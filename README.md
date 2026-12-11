# Community · 우리들의 대화

**친구들과 대화하면 Gemini도 자연스럽게 함께하는 소규모 그룹 채팅 웹앱입니다.**

서로 다른 장소에 있는 2~6명이 같은 채팅방에서 이야기를 나눌 수 있습니다. 별도로 AI를 호출하지 않아도 Gemini가 최근 대화의 흐름을 읽고 생각과 반응을 보탭니다.

[서비스 열기](https://gemini-friends-chat.sh-shin855575.chatgpt.site) · [관리자 페이지](https://gemini-friends-chat.sh-shin855575.chatgpt.site/admin)

> Gemini API 키와 무료 등급 Google 프로젝트가 필요합니다. 무료 사용 여부와 한도는 Google 프로젝트의 결제 설정 및 정책에 따라 달라집니다.

## 주요 기능

| 기능 | 설명 |
| --- | --- |
| 소규모 그룹 채팅 | 방을 만들 때 참여 인원을 2~6명으로 설정합니다. Gemini는 인원수에 포함하지 않습니다. |
| 자연스러운 AI 참여 | 사람들의 메시지가 이어지면 Gemini가 대화 전체의 흐름에 맞춰 참여합니다. 호출 버튼이나 멘션은 필요하지 않습니다. |
| 빠른 전송 표시 | 메시지를 보내면 입력창이 즉시 비워지고 말풍선이 표시됩니다. 전송 실패 시 같은 메시지를 다시 보낼 수 있습니다. |
| 비밀번호 입장 | 초대 링크, 방 비밀번호, 닉네임으로 입장합니다. 참가자에게 별도 API 키나 ChatGPT 계정은 필요하지 않습니다. |
| 방 이름별 주소 | `/rooms/방이름-고유번호` 형식의 초대 주소를 생성합니다. 같은 이름의 방도 서로 구분됩니다. |
| 관리자 로그인 | 관리자는 ChatGPT 계정으로 로그인하며, 최초 연결 후에는 `/admin` 주소로 접속합니다. |

## 사용 방법

### 1. 관리자가 대화방 만들기

1. [관리자 페이지](https://gemini-friends-chat.sh-shin855575.chatgpt.site/admin)를 엽니다.
2. 관리자 계정으로 ChatGPT에 로그인합니다.
3. 최초 이용 시 사이트 소유자의 **비공개 계정 연결 링크**로 현재 로그인 계정을 관리자에 연결합니다.
4. 방 이름, 참여 인원, 방 비밀번호, Gemini API 키를 입력합니다.
5. API 키의 Google 프로젝트가 무료 등급이며 결제가 연결되지 않았는지 확인하고 방을 만듭니다.
6. 생성된 초대 링크와 방 비밀번호를 친구들에게 전달합니다.

관리자 연결은 사이트의 로그인 계정 ID를 기준으로 저장됩니다. 연결된 계정의 연락처 이메일이 달라져도 같은 로그인 ID로 권한을 확인합니다. 비공개 관리자 연결 링크와 API 키는 참가자에게 공유하지 않습니다.

### 2. 친구가 대화에 참여하기

1. 초대 링크를 엽니다.
2. 다른 참가자와 구분되는 닉네임과 방 비밀번호를 입력합니다.
3. 평소 채팅하듯 메시지를 보냅니다. Gemini도 대화에 자동으로 참여합니다.

- **Enter**: 전송
- **Shift + Enter**: 줄바꿈
- **다시 보내기**: 전송에 실패한 메시지 재전송
- **채팅방 나가기**: 현재 닉네임의 입장 자리를 반환

같은 닉네임과 비밀번호로 다시 입장하면 이전 기기의 접속이 해제됩니다. 기존 `?room=방ID` 형식의 링크도 현재 서비스 주소에서 사용할 수 있습니다.

## Gemini API와 사용량

- 사용하는 모델은 `gemini-3.5-flash-lite`입니다.
- AI는 최근 메시지 **30개**를 맥락으로 사용합니다.
- 짧은 시간에 연속으로 도착한 메시지는 묶어서 처리합니다.
- 프로그램 자체의 AI 호출 제한은 **방마다 분당 3회, 하루 30회**이며 일일 기준은 UTC입니다.
- Google의 무료 API 한도는 위 제한과 별개입니다. Google에서 사용량 제한 응답을 받으면 해당 UTC 날짜의 AI 참여를 중단합니다.
- AI가 쉬는 동안에도 사람들끼리 채팅은 계속할 수 있습니다.
- 유료 모델로 자동 전환하거나 결제를 활성화하지 않습니다. API 키만으로 Google 프로젝트의 결제 상태를 확인할 수는 없습니다.

무료 등급의 입력과 응답은 Google 제품 개선에 사용될 수 있습니다. 실제 한도·가격·데이터 처리 조건은 [Gemini API 공식 안내](https://ai.google.dev/gemini-api/docs/pricing)를 확인하세요.

## 기술 구성

- **화면**: React 19, TypeScript, Vinext / Next.js App Router
- **서버**: Cloudflare Workers
- **저장소**: Cloudflare D1
- **AI**: Gemini REST API
- **호스팅·관리자 인증**: ChatGPT Sites 및 Sites의 ChatGPT 로그인
- **메시지 갱신**: 페이지가 보이는 동안 약 1초 간격으로 새 메시지만 조회하는 폴링 방식

AI 응답 생성은 Worker의 `waitUntil`로 처리하므로 사람의 메시지 저장 응답이 AI 생성 완료를 기다리지 않습니다. 작업 잠금과 대화 위치를 관리해 중복 AI 응답을 막고, 클라이언트 메시지 ID로 재전송 중복을 방지합니다.

## 개발 환경에서 실행하기

### 준비 사항

- **Node.js 22.13 이상**
- npm
- 테스트에 사용할 Gemini API 키
- 운영용 배포에는 ChatGPT Sites와 D1 환경이 필요합니다.

```bash
git clone https://github.com/cactus1489/community.git
cd community
npm ci
```

### 로컬 설정

프로젝트 루트에 `.dev.vars`를 만듭니다. 아래 값은 예시이므로 실제 사용할 임의의 긴 값으로 바꿉니다.

```dotenv
OWNER_SETUP_TOKEN=replace-with-a-long-random-owner-proof
CONFIG_ENCRYPTION_KEY=replace-with-a-long-random-encryption-secret
OWNER_EMAIL=owner@example.com
```

| 설정 | 용도 |
| --- | --- |
| `OWNER_SETUP_TOKEN` | 최초 관리자 연결·복구 및 기존 설정 링크를 인증하는 비밀 값 |
| `CONFIG_ENCRYPTION_KEY` | 방별 Gemini API 키의 암호화·복호화에 사용하는 비밀 값 |
| `OWNER_EMAIL` | 관리자 ID 연결 전의 이메일 기반 초기 권한 확인에 사용하는 선택 설정 |

Gemini API 키는 위 파일이 아니라 **방 만들기 화면**에서 입력합니다. 운영 환경에서는 설정 값을 Sites의 런타임 비밀 변수로 등록합니다. 암호화 비밀 값을 바꾸면 기존 방의 API 키를 복호화할 수 없으므로, 데이터 이전 없이 임의로 바꾸지 않습니다.

### 빌드 및 로컬 데이터베이스 초기화

```bash
npm run build
```

처음 실행할 때 다음 SQL 파일을 **순서대로 한 번씩** 적용합니다.

```bash
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_chat.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_group_chat.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_admin_identity.sql
```

이미 적용한 마이그레이션을 다시 실행하면 테이블·컬럼 중복 오류가 발생할 수 있습니다. 새 변경 사항은 기존 SQL을 수정하지 않고 다음 번호의 파일로 추가합니다.

```bash
npm run dev
```

터미널에 표시되는 로컬 주소(기본 `http://127.0.0.1:5173`)로 접속합니다.

> 로컬에는 Sites의 실제 ChatGPT 로그인 경로가 제공되지 않습니다. 개발 중 방 만들기 화면은 로컬 주소 뒤에 `/#setup=<OWNER_SETUP_TOKEN 값>`을 붙여 열 수 있습니다. 로컬 설정 값으로만 테스트하고 이 주소를 공유하지 마세요.

### 검사 명령

```bash
node --test tests/core.test.mjs tests/service.test.mjs tests/client.test.mjs
npx tsc --noEmit
npm run build
```

통합 테스트는 Node의 SQLite 모듈을 사용하며 버전에 따라 experimental 경고가 표시될 수 있습니다.

## 운영 배포

현재 운영 배포는 ChatGPT Sites를 사용합니다.

1. Sites 프로젝트와 D1 바인딩 `DB`를 준비합니다.
2. `.openai/hosting.json`의 프로젝트 ID를 배포할 Sites 프로젝트에 맞춥니다.
3. 런타임 비밀 변수와 D1 마이그레이션을 설정합니다.
4. 운영 빌드와 검사 후 Sites 배포 절차로 게시합니다.
5. ChatGPT에 로그인한 상태에서 소유자 전용 연결 링크로 관리자 계정을 최초 연결합니다.

GitHub에 push하는 것만으로 Sites가 자동 배포되는 구성은 아닙니다. 저장소에 포함된 최초 제작 환경용 `scripts/build-with-runtime.mjs`, `scripts/publish-source.mjs`는 해당 PC의 도구 경로를 사용합니다. 일반 개발에는 위의 `npm` 명령을 사용하세요.

**관리자 인증은 Sites가 검증해 전달하는 사용자 정보가 전제입니다.** 다른 호스팅 환경으로 옮기려면 해당 환경에 맞는 검증된 로그인·권한 처리도 함께 구현해야 합니다.

## 데이터와 보안

- Gemini API 키는 서버에서 **AES-GCM으로 암호화**해 D1에 저장합니다.
- 방 비밀번호는 **PBKDF2 해시**로 저장합니다.
- 참가자의 입장 정보는 `HttpOnly`, `Secure`, `SameSite=Strict` 쿠키를 사용하며 유효 기간은 7일입니다.
- 메시지는 최근 500개를 기준으로 유지하며, 처리 중인 AI 답변이 일시적으로 추가될 수 있습니다.
- 대화는 종단간 암호화되지 않습니다. 자동 AI 참여를 위해 최근 대화가 Google에 전달됩니다.
- API 키, 비공개 관리자 연결 링크, `.dev.vars`, 런타임 데이터는 GitHub에 올리지 않습니다.

## 디렉터리 안내

```text
app/              채팅 화면, 관리자 페이지, 페이지 라우팅
lib/              방·메시지 API, 관리자 권한, AI 참여, 메시지 병합
worker/           Cloudflare Worker 요청 진입점
drizzle/          D1 데이터베이스 마이그레이션
tests/            서버·클라이언트 로직 및 권한 회귀 테스트
scripts/          개발·빌드·배포 보조 도구
docs/             설계와 구현 기록
.openai/          Sites 호스팅 설정
```
