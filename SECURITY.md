# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability, numerical overflow issue, or input-validation bypass in `open-loan-calculator`, please report it privately to the maintainers via GitHub Security Advisories instead of opening a public issue.

Include:
- Affected version and entrypoint (`open-loan-calculator` or `open-loan-calculator/react`).
- Minimal reproduction input or snippet.
- Expected vs. observed behavior.

## Scope Notes

- This library performs pure client/server mathematical calculations and makes no network requests, reads no environment variables, and stores no user data.
- Consumers exposing `calculateLoan()` via an HTTP endpoint remain responsible for transport-level protections such as rate limiting, body-size limits, security headers, and query-string sanitization.
