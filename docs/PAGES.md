# Cloudflare Pages

Use Node.js 24 and run `npm ci`, then `npm run build:pages`. The upload directory is `dist-pages/`. `npm run deploy:pages` performs a local preflight, and `npm run preview:pages` serves a loopback preview. Run `node scripts/check-pages.mjs` from another terminal. See [hosting limits](mission14/HOSTING.md) and [Pages configuration](../deployment/pages/_headers).

For a separately authorized public deployment, set `HUMAN_SITE_ORIGIN` to the project's canonical HTTPS origin, rebuild and repeat the preflight. Use an existing Cloudflare Pages Direct Upload project with `main` as its production branch and supply account credentials through environment variables. The command `npm run deploy:pages -- --publish <project>` checks the project and origin before upload.

The repository does not deploy automatically. If hosted review is needed, enable and verify restricted access to both the Pages preview branch alias and hashed preview URL before uploading review material. After deployment, check deep links, browser caching, model loading and mobile interaction. For rollback, select the prior known-good production deployment in the Cloudflare dashboard.
