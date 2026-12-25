# 한판 — 오목과 바둑

링크 하나로 친구와 각자 폰에서 두는 오목·바둑. 혼자서는 서른여섯 단계 여행, 오늘의 묘수, 여덟 가지 컨셉.

- 바로 하기: https://manamune00000001-sys.github.io/hanpan/
- 설치: 폰 브라우저에서 열고 「홈 화면에 추가」
- 빌드 과정 없는 정적 웹앱(HTML·CSS·JS). 온라인 대국은 공개 MQTT 중계를 거쳐 돌 좌표와 별명만 오갑니다.

## 쓴 것

- 제목 글꼴: 마루 부리(네이버 · SIL Open Font License 1.1) — `fonts/출처.txt`
- 그 밖의 그림(판·돌·아이콘)과 소리는 전부 코드로 그립니다.

## 시험

```
deno run --allow-read tools/test-omok.js quick
deno run -A tools/test-go.js --quick
deno run --allow-net --allow-read tools/test-net.js
deno run --allow-net --allow-read tools/test-online.js
```
