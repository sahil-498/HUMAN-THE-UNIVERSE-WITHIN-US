# Pages Free limits and estimated cost

| Measure | CP-14 local build | Pages Free |
| --- | ---: | ---: |
| Total artifact | 65,962,991 bytes (62.91 MiB) | Cloudflare documents per-file and file-count ceilings |
| Files | 126, including `_headers` | 20,000 via Wrangler |
| Largest file | 6,447,635 bytes (6.15 MiB), `data/anatomy-database.json` | 25 MiB per asset |
| Largest model | 5,864,208 bytes (5.59 MiB), `du-lower-limb-female.glb` | 25 MiB per asset |
| Oversized files | 0 | 0 permitted |
| `_headers` rules | 7 | 100 rules, 2,000 characters per line |
| Hosting charge | Estimated **$0/month** for this static build | Static requests are free and unlimited |

The absolute origin changes three small metadata files. Treat the [asset inventory](assets.json) as the measurement for the tested local artifact. Direct Upload takes local output, so the Pages Git-build quota does not govern the local build step. A separately purchased domain and its renewal are outside the hosting estimate. [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/), [Direct Upload limits](https://developers.cloudflare.com/pages/get-started/direct-upload/#limits), [static asset pricing](https://developers.cloudflare.com/pages/functions/pricing/#static-asset-requests).

## R2 contingency

No R2 is required. If a later asset exceeds 25 MiB, keep its geometry and credits intact. A separately approved option is R2 Standard behind a custom asset hostname, with checksum-versioned keys, correct GLB metadata, and a CORS allowlist for the production origin. Update the asset schema and CSP for the exact new origin and retest asset delivery, cache and failure paths. Review-only objects require a private access policy and should not use a public bucket.

For example, 1 GB-month stored, 1,000 writes and 1 million origin reads in a month cost an estimated $0 within R2 Standard's 10 GB-month, 1 million Class A and 10 million Class B allowances, assuming the rest of the account is within those allowances. An additional 1 million Class B reads above the allowance costs $0.36 at the published Standard rate. Internet egress is free. Confirm billing at approval time. No storage or paid service was enabled. [R2 pricing](https://developers.cloudflare.com/r2/pricing/).
