# nvsk_api

## Authentication

This service does **not** issue tokens. Access tokens are issued by the central
Generic Authentication API (`POST {AUTH_API_BASE_URL}/login`) and verified here
with its RSA public key (`GET {AUTH_API_BASE_URL}/public-key-read`, RS256). The
key is cached in Redis for 5 min (shared across workers) plus a short per-process
in-memory cache — see `oauth/public-key-manager.js`. Verification is fully local;
there is no refresh-token flow — clients re-run `POST /login` when a token
expires. The token's `state_id` claim must match the `:stateId` path parameter
on every protected route. See `.env.example` for configuration.
