# Summer72Wang.github.io

Personal academic homepage of Xia (Summer) Wang: https://summer72wang.github.io/

Plain HTML and CSS, with no build step.

| File | What it holds |
| --- | --- |
| `index.html` | All page content: profile, news, publications, honors, talks, experience, service |
| `404.html` | Page GitHub Pages shows for missing URLs (root-absolute paths) |
| `style.css` | All styling |
| `assets/img/profile.jpg` | Profile photo |
| `assets/img/me-and-cats-*.webp` | Clay illustration with the two cats, in the footer and on the 404 page |
| `assets/pdf/Xia_Wang_CV.pdf` | CV linked from the header |
| `favicon.ico`, `icon-192.png`, `apple-touch-icon.png` | Browser tab and home-screen icons |
| `assets/img/pubs/`, `assets/files/` | Publication teaser images; posters, slides and talk videos |
| `publications/`, `cv/` | Redirects from the old site's URLs |
| `assets/claycats/` | The two clay cats that follow the pointer on desktop, and the CATS switch in the header (see its README) |
| `assets/theme.js` | The moon/sun switch in the header and the starry night sky of the dark theme |

## Updating

- **News, talks, honors:** add an `<li>` at the top of the list in `index.html`. Items in the `hidden` list appear after "Show more...".
- **Publications:** copy one `<div class="pub">` block. Set `data-type` to `journal`, `conference`, `workshop` or `manuscript`; the filter buttons and their counts update automatically. Teaser images go in `assets/img/pubs/` as 540×336 JPGs (shown at 180×112); copy the `pub-thumb has-img` markup from an existing entry. A paper without an image can use the venue-badge form, as the memory-form entry does.
- **CV:** replace `assets/pdf/Xia_Wang_CV.pdf`.
- **Cursor cats:** visitors turn them off with the CATS switch in the header. To remove them from the site, delete the `#cats-toggle` button and the `assets/claycats/site.js` script tag in `index.html`.
- **Light and dark themes:** every visitor starts in the light theme; the moon/sun switch turns on the night sky, and the site remembers that choice. The dark colors are the `:root[data-theme="dark"]` variables near the top of `style.css`. A new page needs the small theme `<script>` at the top of `<head>`, the `#theme-toggle` button and the `assets/theme.js` script tag; copy them from `404.html`.

## Preview locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploying

Pushing to `master` runs `.github/workflows/deploy.yml`, which copies the site to the `gh-pages` branch that GitHub Pages serves.
