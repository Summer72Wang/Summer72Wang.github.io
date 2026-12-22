# Summer72Wang.github.io

Personal academic homepage of Xia (Summer) Wang: https://summer72wang.github.io/

Plain HTML and CSS, with no build step.

| File | What it holds |
| --- | --- |
| `index.html` | All page content: profile, news, publications, honors, talks, experience, service |
| `style.css` | All styling |
| `assets/img/profile.jpg` | Profile photo |
| `assets/pdf/Xia_Wang_CV.pdf` | CV linked from the header |
| `favicon.ico`, `icon-192.png`, `apple-touch-icon.png` | Browser tab and home-screen icons |
| `assets/img/pubs/`, `assets/files/` | Publication teaser images; posters, slides and talk videos |
| `publications/`, `cv/` | Redirects from the old site's URLs |

## Updating

- **News, talks, honors:** add an `<li>` at the top of the list in `index.html`. Items in the `hidden` list appear after "Show more...".
- **Publications:** copy one `<div class="pub">` block. Set `data-type` to `journal`, `conference`, `workshop` or `manuscript`; the filter buttons and their counts update automatically. Teaser images go in `assets/img/pubs/` as 540×336 JPGs (shown at 180×112); copy the `pub-thumb has-img` markup from an existing entry. A paper without an image can use the venue-badge form, as the memory-form entry does.
- **CV:** replace `assets/pdf/Xia_Wang_CV.pdf`.

## Preview locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploying

Pushing to `master` runs `.github/workflows/deploy.yml`, which copies the site to the `gh-pages` branch that GitHub Pages serves.
