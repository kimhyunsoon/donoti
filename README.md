# 두노티 (donoti)

> 이 서비스는 26년12월16일 운영을 마쳤어요. 코드는 기록으로 남겨 둬요.

상품 재고와 가격, 영화 잔여석, 환율과 주가, 게시판 새 글을 일정에 맞춰 확인하고 바뀌면 Web Push 로 알리는 감시 PWA.

## 구조

```
 브라우저(PWA)
      |
 gateway Caddy (TLS, dogroo 저장소의 gateway/)
      |                     |
     /api                  나머지
      |                     |
 backend  Rust(axum, rusqlite)   frontend  Lit 3 + Vite, Caddy 정적 서빙
   |-- 스케줄러 -> 크롤러(쇼핑, 영화, 시세, 게시판)
   |-- 알림 큐 -> Web Push
   '-- SQLite (감시, 알림, 구독)
```

| 폴더 | 내용 |
|---|---|
| `backend/` | API 서버, 스케줄러, 크롤러, 알림 발송 |
| `frontend/` | 화면, 감시 등록 폼, 서비스 워커 |
| `deploy/` | docker compose, 배포 스크립트 |
| `docs/` | 구조, 크롤러 작성 요령 |
| `assets/` | 로고와 아이콘 원본 |
