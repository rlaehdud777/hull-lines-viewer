# hull-lines-viewer

오프셋 테이블(`offset-table.txt`)로 선도 3종(Body Plan, Half Breadth Plan, Profile Plan)을 그리는 정적 웹 앱입니다. 빌드 도구·서버 없이 HTML, CSS, JavaScript, SVG만 씁니다.

## 한눈에 보기 (주요 파일)

| 구분 | 경로 | 내용 |
|---|---|---|
| 앱 화면 | `index.html` | 화면 구성과 스타일 |
| 계산 | `src/geometry.js` | 버턱선 교차점 계산(선형 보간), 입력 검증 |
| 파싱 | `src/parser.js` | offset 표 읽기, 한국어 오류 |
| 그리기 | `src/renderer.js` | Body / Half Breadth / Profile SVG |
| 상태 | `src/history.js` | 이전 상태로 되돌리기 스택 |
| 동작 | `src/app.js` | 파일 입력, 버튼, 선택, SVG 저장 |
| 내장 데이터 | `src/sample-data.js` | 원본 offset-table.txt 내장본 |
| 테스트 | `tests/` | `node --test tests/` (76개) |
| 문서 | `README.md`, `DEVLOG.md`, `VERIFICATION.md`, `APP_GUIDE.md`, `VIDEO_SCRIPT.md` | 실행법, 개발 기록, 검증표, 앱 설명서, 발표 대본 |

> 곡선(Catmull-Rom 등) 보간 기능은 포함하지 않았습니다. 정확성 기준은 직선 선형 보간입니다.

## 실행 방법 (file:// 환경)

1. 저장소를 내려받은 뒤 `index.html`을 브라우저로 **더블클릭**하면 바로 실행됩니다. 별도 서버나 설치가 필요 없습니다.
2. 기본 데이터는 `src/sample-data.js`에 들어 있어서 `file://`에서도 동작합니다.
3. 로컬 서버를 쓰고 싶다면 저장소 폴더에서 `python -m http.server 8000` 후 `http://localhost:8000`을 엽니다.

## 사용법
- **파일 불러오기**: 상단 파일 선택, 또는 `.txt` / `.csv`를 점선 영역에 끌어다 놓습니다. 잘못된 파일은 한국어 오류로 알려 주고 화면은 그대로 둡니다.
- **기본 데이터로 되돌리기**: 내장 원본 데이터로 돌아갑니다.
- **현재 파일 비우기**: 도면을 모두 지우고 빈 화면을 만듭니다. 같은 파일을 다시 올리면 바로 다시 그려집니다.
- **이전 상태로 되돌리기**: 바로 직전 데이터 상태로 돌아갑니다(최대 20단계). 되돌릴 기록이 없으면 버튼이 비활성화됩니다.
- **1:1 비율 고정**: 켜면 X와 Y의 실제 비율로 그립니다. 끄면 세로가 확대되어 보이며, 화면에 안내가 표시됩니다.
- **대칭 보기**: Body / Half Breadth Plan을 -Y ~ +Y로 봅니다.
- **선택 강조**: 선이나 칩, Profile 우측 범례 `Y = …`를 누르면 나머지가 흐려집니다. 다시 누르면 해제합니다.
- **마우스 오버**: 선 위의 점에 올리면 스테이션, X, Y, Z 값이 나옵니다.
- **버턱선 Y 입력**: Profile Plan에서 쉼표로 구분해 입력합니다(소수 3자리까지, 0 초과, 최대 반폭 이하, 중복 불가).
- **SVG 저장**: 각 도면 우측 상단 버튼으로 현재 화면을 `.svg` 파일로 받습니다.
- **원본 데이터 표**: 도면 아래 "원본 오프셋 데이터 표 보기"를 펼치면 스테이션×수선 반폭 표가 나옵니다.

## 테스트 실행
외부 패키지 없이 Node.js 내장 테스트 러너를 씁니다(Node 18 이상).
```bash
node --test tests/
```
현재 76개 테스트가 파싱, 버턱선 계산, 도면 출력, 입력 검증, 이전 상태 스택, 화면 요소를 확인합니다.

## 프로젝트 구조
```
index.html                 앱 화면 (대시보드, 컨트롤)
src/
  sample-data.js           기본 offset-table.txt 내장본 (원본과 동일 내용)
  parser.js                CSV 파서 (주석·빈 줄 무시, 한국어 오류)
  geometry.js              버턱선 교차 계산(선형 보간), 입력 검증
  renderer.js              SVG 도면 생성 (순수 함수), 빈 상태 안내·원본 표
  history.js               이전 상태 스택(되돌리기), UI와 분리된 순수 로직
  app.js                   파일 입력, 이벤트, 화면 갱신, SVG 저장
tests/
  parser.test.js           파서 테스트
  geometry.test.js         버턱선 계산 테스트 (3.27, 5.578, 4.894 등)
  renderer.test.js         도면·토글·강조 테스트
  breadth-input.test.js    버턱선 Y 입력 검증 테스트
  fixtures/offset-table.txt  테스트용 원본 복사본
```

## GitHub Pages로 배포하는 방법
1. 저장소를 **공개(Public)** 으로 바꿉니다. 이 작업은 사용자가 직접 합니다(Settings → General → Change visibility).
2. Settings → Pages에서 Source를 `Deploy from a branch`, 브랜치를 `main`, 폴더를 `/ (root)`로 지정합니다.
3. 몇 분 뒤 `https://<사용자명>.github.io/hull-lines-viewer/` 에서 확인합니다.

공개 전 점검 항목은 `VERIFICATION.md` 6번과 최종 보고를 참고하세요.

## 데이터에 관한 주의
- 모든 좌표 단위는 원본과 같은 **미지의 길이 단위**입니다. 단위 기호(m, mm 등)는 붙이지 않습니다.
- X축은 비등간격 스테이션의 실제 `position` 값을 씁니다.
- 원본 `offset-table.txt`는 수정하지 않습니다.
