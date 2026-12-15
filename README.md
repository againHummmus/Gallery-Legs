# Gallery Legs

An endless gallery wall with public domain paintings from the
[Art Institute of Chicago API](https://api.artic.edu/docs/), built with three.js.

```
npm install
npm run dev
```

Walk with A / D, the arrow keys, the mouse wheel, or by holding the left or right
half of the screen. Hover a painting to see its title and artist,
click it to look at it up close. Click again, press Esc or walk on to step back.

## Deployment

`dist/` is static, but the host must proxy two paths and add an `AIC-User-Agent`
header to both. Without the header the museum's image server answers 403.

| Path            | Target                      |
| --------------- | --------------------------- |
| `/aic-api/*`    | `https://api.artic.edu/*`   |
| `/aic-images/*` | `https://www.artic.edu/*`   |

`npm run dev` and `npm run preview` already do this (see `vite.config.js`). The
museum asks for a project name and a contact email in the header; set them with
the `AIC_USER_AGENT` environment variable.

### Cloudflare Pages

The proxy for Cloudflare Pages lives in `functions/` (routes) and
`server/aic-proxy.js` (the shared code); `wrangler.toml` points Pages at `dist/`.

```
npm run pages:dev   # build, then run the site and functions locally on :8788
npm run deploy      # build, then upload to Cloudflare Pages
```

For `pages:dev`, put `AIC_USER_AGENT="name (email)"` in a `.dev.vars` file. In
production set it under the Pages project's Settings → Variables and Secrets.
