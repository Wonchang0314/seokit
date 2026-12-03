# 주문 API

## GET /api/orders

성공 (200)

```json
{ "items": [{ "id": "o-1", "customer": "김하늘", "total": 32000, "status": "paid" }] }
```

실패 (401 · 500 · 503)

```json
{ "error": { "code": "UPSTREAM_TIMEOUT", "message": "주문 서버가 응답하지 않습니다" } }
```

실패 응답에는 `items` 가 없다. 주문 서버는 점검 시간(매일 03:00 무렵)과 트래픽이 몰릴 때 503 을 낸다.
