# 한영외고 통학버스 노선 안내

GitHub Pages에 바로 게시할 수 있는 HTML/CSS/JavaScript 정적 웹사이트입니다. 빌드 도구나 서버는 필요하지 않습니다.

## GitHub Pages 게시

1. `hanyoung-bus-map` 폴더 안 파일을 GitHub 저장소의 루트 또는 `docs/` 폴더에 업로드합니다.
2. `config.js`의 `naverMapClientId`에 NAVER Maps Web Dynamic Map Client ID를 입력합니다.
3. NAVER Cloud Maps 애플리케이션의 Web 서비스 URL에 GitHub Pages의 호스트를 등록합니다. 예: `username.github.io` (경로나 포트 제외)
4. 저장소의 **Settings → Pages**에서 게시 소스와 폴더를 선택합니다.

Client ID는 브라우저에서 사용되므로 공개됩니다. 도메인 제한을 설정하고 Client Secret은 절대로 웹 파일에 넣지 마세요.

## 노선·정류장 데이터 수정

`routes.js`에서 노선별 정류장명, 시각, 승차 안내, 지도 좌표를 수정합니다. 시내버스 정류소를 참조한 경우 ARS 번호와 정류소명을 기록합니다. 시설이나 도로명주소 기준 좌표에는 ARS 번호 대신 `null`을 쓰고 기준 지점을 기록합니다. 좌표 배열의 마지막 값에는 승차 위치를 추정한 근거를 덧붙일 수 있습니다.

```js
["정류장명", "06:50", "승차 안내", [37.12345, 127.12345, "00000", "참조 정류소명"]]
```

지도 마커는 [서울시 버스정류소 위치정보](https://data.seoul.go.kr/dataList/OA-15067/A/1/datasetView.do)의 2026-11-02 자료와 주변 시설의 공개 주소를 참고한 추정 위치입니다. 점선은 연속한 두 지점 사이의 직선을 나타냅니다.

## 로컬 미리보기

정적 파일이므로 `index.html`을 브라우저로 열 수 있습니다. 다만 지도를 보려면 유효한 NAVER Maps Client ID와 허용 도메인 설정이 필요합니다. 로컬에서 확인할 때는 `localhost`도 Web 서비스 URL에 등록해야 합니다.
