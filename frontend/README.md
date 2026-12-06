This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Desktop auth API

Electron 데스크톱 로그인 연동용 Steam OpenID 엔드포인트:

- `GET /api/auth/steam/start`
- `GET /api/auth/steam/callback`
- `GET /api/auth/me`

필수 환경 변수:

- `STEAM_WEB_API_KEY`
- `STEAM_AUTH_TOKEN_SECRET` (없으면 `CRON_SECRET` 사용)
- `STEAM_APP_TOKEN_TTL_SEC` (선택, 기본 86400초)
- `ENABLE_DESKTOP_AUTH` (선택, `false`면 desktop auth API 비활성화)

기존 웹 페이지/기능 서빙에는 영향을 주지 않는 부가 API입니다.

## Getting Started

First, run the development server:

```bash
nvm use
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Supabase 시즌 통계 동기화

Windows 수집 PC에서 매시간 최신 패치 번들을 게시한다. 프런트엔드 최초 배포 이후에는 Storage의 `manifest.json` 교체만으로 브라우저 통계를 갱신한다. 서버에서 번들을 직접 읽는 페이지의 초기 통계는 배포 시점 기준이다.

### 버킷과 프런트엔드 설정

1. Supabase Free 프로젝트의 **Storage → New bucket**에서 이름을 `season-stats`로 입력하고 **Public**을 켠다. 이 워커 전용 버킷을 만들고 객체 버전 관리는 끈 상태로 둔다. 파일은 공개 URL로 읽을 수 있고, 쓰기와 정리는 수집 PC의 서비스 역할 키로 수행한다. [버킷 생성](https://supabase.com/docs/guides/storage/buckets/creating-buckets) · [공개 버킷 접근 권한](https://supabase.com/docs/guides/storage/buckets/fundamentals)
2. Vercel 빌드 환경의 `NEXT_PUBLIC_SEASON_SNAPSHOT_BASE_URL`에 `https://<project-ref>.supabase.co/storage/v1/object/public/season-stats`를 설정하고 한 번 배포한다. 다른 버킷을 사용하면 URL의 마지막 부분도 바꾼다. [공개 URL 형식](https://supabase.com/docs/guides/storage/serving/downloads)
3. 워커는 버전 파일을 1년, 포인터를 1시간 캐시하도록 게시한다. 브라우저는 포인터 조회 결과를 메모리에서 60초간 재사용하며 HTTP 캐시 만료 후 새 버전을 볼 수 있다. URL을 생략하거나 원격 조회가 실패하면 번들에 포함된 버전의 파일을 사용한다. 원격 요청별 제한 시간은 3초다.

### Windows 수집 PC 설정

Node.js 20.19.5 이상을 사용한다. 다음 값을 작업 계정만 읽을 수 있는 저장소 밖의 파일(예: `C:\ERWAGG-config\supabase.env`)에 둔다. 서비스 역할 키는 수집 PC에만 저장한다.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<프로젝트의 service_role 키>
SUPABASE_SEASON_SNAPSHOT_BUCKET=season-stats
```

PowerShell에서 저장소의 `frontend` 디렉터리로 이동해 실행한다.

```powershell
node scripts/fast-path-sync.mjs --patch 13.2 --dry-run --force
node --env-file="C:\ERWAGG-config\supabase.env" scripts/fast-path-sync.mjs --patch 13.2
```

첫 명령은 원격 환경 변수를 생략하면 배포 번들을 기준으로 스테이징과 품질 검사를 수행한다. 환경 파일을 함께 넘기면 원격 포인터를 기준으로 드라이런한다. 기본 입력은 `public/data/<patch>/character-season-bundle.json`이다. 다른 위치의 수집 결과는 `--bundle "C:\경로\character-season-bundle.json"`으로 지정한다.

작업 스케줄러에서 두 번째 명령을 수집 완료 후 1시간마다 반복하도록 등록한다. 프로그램은 `node.exe`의 절대 경로, 인수는 `--env-file`부터 명령 끝까지, 시작 위치는 `frontend`의 절대 경로다. 버킷마다 수집 PC 한 대를 사용하고 중복 실행 정책은 **새 인스턴스 시작 안 함**을 선택한다. 패치 전환 시 `--patch`를 갱신한다.

### 상태, 보관 및 복구

- 기본 쿨다운은 마지막 업로드 후 50분이다(`--min-interval-minutes`). 이후에도 입력의 SHA-256이 같으면 건너뛴다. 상태 파일 기본 위치는 OS 임시 디렉터리의 `erwagg-fast-path-state.json`이며 `--state-file`로 저장소 밖의 영속 경로를 지정할 수 있다. `--force`는 쿨다운과 동일 해시 검사를 건너뛰고 품질 검사는 수행한다.
- 표준 출력은 실행당 JSON 한 줄이다. `published`는 버전 업로드, 포인터 교체, 보관 정리와 상태 기록까지 성공한 경우다. `cooldown`, `skipped`, `dry_run`도 종료 코드 0이다. 게임 수 감소, 직전 대비 실험체 수 80% 미만 또는 잘못된 수치가 발견되면 게시 전에 `circuit_broken`과 종료 코드 1을 반환한다.
- 포인터의 `fastPath.retainedVersions`에는 최근 게시 해시가 순서대로 들어간다. `--keep-snapshots` 기본값은 현재 버전을 포함해 3개다. 새 버전이 완성된 후 오래된 해시 폴더를 지우므로 업로드 중에는 새 버전 한 개만큼의 추가 여유 공간이 필요하다. Storage 사용량과 전송량은 프로젝트 대시보드에서 확인한다.
- Storage 오류는 `error`와 종료 코드 1을 반환한다. 데이터 업로드 실패 시 기존 포인터로 계속 서비스한다. 포인터 교체 후 정리가 실패하면 새 버전이 이미 공개되었다는 메시지가 출력된다. 원인을 해결한 뒤 같은 입력으로 `--force` 재실행하면 정리를 다시 시도한다. 강제 종료 후 잠금 파일 생성 오류(`EEXIST`)가 계속되면 해당 PC에서 게시 프로세스가 종료됐는지 확인한 후 오류 경로의 `.lock` 파일을 삭제한다.
