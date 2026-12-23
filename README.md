# easyDOE (DOE LAB / DOE Auto)

제조·공정 최적화를 위한 **실험계획법(DOE, Design of Experiments)** 웹 애플리케이션입니다.
2수준 요인실험 설계부터 데이터 입력, 분산분석(ANOVA), 잔차 진단, 최적 조건 도출, 확인 실험, 보고서까지 10단계로 진행하고, 곡률이 보이면 반응표면(RSM)으로 이어갑니다.

통계 계산은 모두 브라우저에서 합니다. 서버나 로그인 없이 바로 쓸 수 있습니다.

---

## 운영 주소

| 배포 | 주소 / 설정 | 배포 방식 |
|---|---|---|
| GitHub Pages | https://greeme99.github.io/easyDOE/ | `main` 병합 시 GitHub Actions(`deploy.yml`)가 빌드해 `gh-pages` 브랜치로 게시 |
| Vercel | 프로젝트 `easy-doe` (Root Directory `app`, Framework Vite) | `main`은 운영 배포, PR은 미리보기 배포. `gh-pages` 브랜치는 건너뜀 |

앱 경로는 배포처마다 다릅니다. GitHub Pages는 `/easyDOE/` 아래, Vercel은 도메인 루트(`/`)에서 열립니다. Vite가 빌드할 때 `VERCEL` 환경변수로 구분합니다(`app/vite.config.js`).

---

## 주요 기능

### 10단계 DOE 워크플로우 (`Step01` ~ `Step10`)
1. **실험 설계**: 인자와 수준(-1/+1), 반복 수, 중심점 수를 정하고 2^k 완전요인 실험표와 무작위 순서를 만듭니다. 범주형 인자가 있으면 중심점은 쓰지 않습니다.
2. **데이터 입력**: 측정값을 직접 입력하거나 Excel 양식으로 내려받아 채운 뒤 올립니다(`xlsx`).
3. **그래프 탐색**: 주효과도, 교호작용도.
4. **전체 모형**: 계수, ANOVA, R²/수정 R², 파레토 차트, 중심점이 있으면 곡률(Ct Pt) 검정.
5. **축소 모형**: 유의하지 않은 항을 차례로 빼는 순차 풀링.
6. **잔차 분석**: 정규성, 등분산성, 독립성 진단.
7. **수학적 모형**: 코드화·실제 단위 회귀식과 예측 시뮬레이터.
8. **반응 최적화**: 최대·최소·목표값 조건 찾기(바람직함 함수).
9. **확인 실험**: 재현 실험 결과와 예측값 비교.
10. **보고서**: 분석 결과를 PPT 슬라이드로 미리 보고 PPTX로 내려받기.

### 반응표면(RSM) — 상단 메뉴 `반응표면`
- 회전형·면중심 **중심합성설계(CCD)**, **Box–Behnken** 설계
- 2차 모형, 분산분석(선형·제곱·교호작용 항 묶음), 적합성 결여 검정
- 정상점과 유형(최대·최소·안장점), 등고 그림, 반응 최적화
- 4단계에서 곡률이 유의하면 "반응표면 실험으로 이어가기" 버튼으로 바로 이어집니다.

### 플레이북 — 상단 메뉴 `플레이북`
현장 질문 하나를 데모 실험으로 끝까지 따라 하는 사례 모음입니다. 상단 탭으로 플레이북을 고르고, 사례 바로가기로 원하는 사례로 이동합니다.

| 플레이북 | 주제 | 사례 |
|---|---|---|
| Playbook-01 | 2수준 요인실험 현장 적용 (목표값, 순차 풀링, 곡률, 반복 없는 선별, 범주형 인자) | 5건 |
| Playbook-02 | 실험 계획 고르기와 현장 응용 (설계 선택, 무작위 순서, 사출 2⁴+중심점, 일자 블록, 강건 조건, 미니탭 메뉴 대응) | 6건 |
| Playbook-03 | 반응표면(RSM) (반응 수율 CCD, 스퍼터 막두께 BBD) | 2건 |

결과 수치는 easyDOE 엔진으로 계산한 값이며, `app/tests/guides.test.js`가 다시 계산해 본문과 같은지 검사합니다.

### 사용설명서·프로젝트 저장
- **사용설명서**(상단 메뉴): 화면별 사용법과 용어
- **프로젝트 저장**: 브라우저(localStorage) 저장, `.doe.json` 파일 내보내기·불러오기

---

## 기술 스택

### Frontend (`app/`) — 운영 중
- **Framework / Build**: React 19, Vite 8
- **Styling**: Tailwind CSS v4
- **통계 엔진**: `src/doeEngine.js`(요인실험), `src/rsmEngine.js`(반응표면). 외부 통계 라이브러리 없이 직접 구현
- **Visualization**: Plotly.js(`react-plotly.js`), SVG 차트, Lucide React
- **Export**: PptxGenJS(보고서), SheetJS(`xlsx`, 측정값 양식)

### Backend (`backend/`) — 현재 화면과 연결되지 않음
FastAPI, Statsmodels, Supabase, Google Generative AI로 만든 이전 서버 코드입니다. 지금 웹앱은 이 서버를 호출하지 않으며 배포돼 있지 않습니다. 다시 연결하려면 인증 처리와 `/api/analyze`의 2차항 처리 등을 먼저 손봐야 합니다.

---

## 검증

```bash
cd app
npm run lint
npm test
```

- **엔진 대조**: 요인실험 결과를 독립 최소제곱(OLS) 계산과 대조하고, 반응표면 계수·표준오차·p값·R²를 Python statsmodels 기준값과 대조합니다.
- **화면 렌더링**: 10단계, 반응표면, 플레이북, 사용설명서 화면을 서버 렌더링으로 그려 오류가 없는지 확인합니다.
- **플레이북 수치 재현**: 사례 본문의 수치를 데모 데이터로 다시 계산해 비교합니다.
- PR마다 GitHub Actions(`ci.yml`)가 lint, test, build를 돌립니다.

---

## 프로젝트 구조

```text
easyDOE/
├── app/                        # React + Vite 프론트엔드 (운영)
│   ├── src/
│   │   ├── components/         # Step01~Step10, RsmPage, GuidePages(플레이북·사용설명서), SvgCharts
│   │   ├── guides/             # playbooks.js, manual.js, demoProjects.js(데모 실험 데이터)
│   │   ├── report/             # 보고서 슬라이드 구성
│   │   ├── doeEngine.js        # 요인실험 통계·최적화 엔진
│   │   ├── rsmEngine.js        # 반응표면 설계·2차 모형·정상점·최적화
│   │   └── equations.js        # 회귀식 문자열
│   ├── tests/                  # node --test 테스트
│   ├── vercel.json             # SPA 새로고침 처리, gh-pages 배포 제외
│   ├── vite.config.js          # 배포처별 base 경로
│   └── package.json
├── backend/                    # 이전 FastAPI 서버 (미연결)
├── docs/E2E_시나리오북.md       # E2E 테스트 시나리오와 점검 결과
├── .github/workflows/          # ci.yml(PR 검사), deploy.yml(GitHub Pages 배포)
├── easyDOE.bat                 # Windows 원클릭 실행
├── USER_GUIDE.md
└── DEPLOYMENT.md
```

---

## 빠른 시작

### Windows 원클릭 실행
루트의 `easyDOE.bat`를 실행하면 의존성을 확인하고 개발 서버를 띄운 뒤 Chrome으로 `http://localhost:5173/easyDOE/`를 엽니다.

```powershell
.\easyDOE.bat
```

### 수동 실행
```bash
cd app
npm install
npm run dev        # http://localhost:5173/easyDOE/
npm run build      # app/dist/ 생성
```

환경 변수는 필요하지 않습니다.

### Vercel에 새로 배포할 때
1. Vercel 대시보드 **Add New → Project**에서 `greeme99/easyDOE`를 Import
2. **Root Directory** `app`, **Framework** Vite (Build `vite build`, Output `dist`는 기본값)
3. Node.js 22.x 이상, 환경 변수 없음

---

## 관련 문서

- [USER_GUIDE.md](./USER_GUIDE.md) — 단계별 사용 방법과 팁
- [docs/E2E_시나리오북.md](./docs/E2E_시나리오북.md) — E2E 테스트 시나리오와 점검 결과
- [DEPLOYMENT.md](./DEPLOYMENT.md) — 이전 백엔드(Render·Supabase) 연결용 배포 가이드
