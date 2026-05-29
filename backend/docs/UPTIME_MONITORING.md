# Uptime Monitoring

Use Render health checks for instance restarts and deploy safety, plus an external uptime monitor for independent downtime alerts.

## Render Health Check

Configure the backend Render web service health check path:

```text
/health
```

Expected result:

```json
{
  "ok": true,
  "db": "ok"
}
```

Render treats any `2xx` or `3xx` response as healthy and any `4xx` or `5xx` response as unhealthy. `/health` intentionally checks database connectivity so Render does not keep routing traffic to an API instance that cannot reach Postgres.

## External Monitors

Create external uptime monitors for these production targets:

| Name | Method | URL | Expected |
| --- | --- | --- | --- |
| Service API health | `GET` | `https://api-service.example.com/health` | `200`, JSON includes `"ok":true` and `"db":"ok"` |
| Service frontend | `GET` | `https://service.example.com/` | `200` |
| QuickBooks webhook auth | `POST` | `https://api-service.example.com/api/quickbooks/webhook` | `401`, JSON includes `"Invalid QuickBooks webhook signature"` |

For the QuickBooks webhook monitor, send:

Headers:

```text
Content-Type: application/json
```

Body:

```json
{}
```

Do not include `intuit-signature`. A `401` response proves the public webhook endpoint is reachable and still rejecting unauthenticated webhook traffic. A `404`, `5xx`, timeout, or `2xx` should alert.

## Suggested Alert Policy

- Alert after 3 failed checks to avoid one-off regional network noise.
- Use a 60 second check interval for the API and frontend.
- Use a 5 minute check interval for the QuickBooks webhook auth check.
- Send alerts by email at minimum; add SMS/phone escalation before launch if available.
- Add SSL expiration alerts for both production domains.

## Provider Notes

Sentry Uptime is useful for simple `2xx` URL checks, but the QuickBooks webhook check needs a monitor that can treat `401` as the expected healthy response.

Better Stack supports expected status code monitors through the `expected_status_code` monitor type. UptimeRobot API monitors can also validate response status/body behavior. Either is suitable for the QuickBooks webhook auth check.
