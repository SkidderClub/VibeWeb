# Vibe Client website

A responsive, static HTML/CSS/JavaScript website for **Vibe**, ready for GitHub Pages. No framework, runtime server, API keys, or production dependencies.

## Preview locally

Requires Node.js 22 or later:

```sh
node scripts/serve.mjs
```

Open **http://127.0.0.1:4173** to preview the full site, including the module playground and automatic release checks. The download link and thank-you dialog also work when you open `index.html` directly. `npm start` also works; in Windows PowerShell with restricted script execution, use `npm.cmd start`.

## Publish on GitHub Pages

1. Push the website files to a GitHub repository on `main` or `master`. The existing `.gitignore` excludes the temporary client checkout and testing tools.
2. In **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, your website branch, and the root folder.
3. Push changes to that branch to update the website.

All asset URLs are relative, so both `username.github.io` and `username.github.io/repository/` work. Keep `CNAME` when deploying to the existing custom domain. The `.cache` source checkout and testing tools are ignored and are not public site files.

## Updating modules and screenshots

`data/client.json` holds every module and setting of Vibe 26.4. It is exported from the running game, so names, defaults, limits and visibility rules match the client. `tools/WebsiteShots.java` is the client game test that exports the list and takes the screenshots.

1. Clone `SkidderClub/Vibe` into a separate folder, so your own work is not touched.
2. Copy `tools/WebsiteShots.java` to `fabric/src/gametest/java/dev/vibe/fabric/screen/` and follow the setup notes at the top of the file.
3. In `fabric`, run `gradlew runClientGameTest -PwebsiteOut=<folder> -PwebsiteOnly=data,menu,casino,games,themes,tools,hud,world,weapons`. The groups can also run one at a time.
4. In this repository, run `node scripts/export-client.mjs <folder>/client-raw.json <vibe commit>`.
5. Copy the pictures you want to `assets/screenshots/26.4/` and list them in `js/galleries.js`.

The playground follows the client's visibility rules. **Show all settings** shows every control. Nothing in it runs client code.

`js/source-parser.js`, `js/constructed-settings.js` and `scripts/sync-client.mjs` read the Vibe Legacy (Forge 1.8.9) source. The website no longer uses them.

## Downloads

The Download button links directly to the newest published stable release in **SkidderClub/Vibe** that contains `VibeLauncher.jar` or `VibeLauncher-<version>.jar`. The site checks the GitHub release list because client and launcher builds share the repository. **View launcher release** opens the release that supplies the download.

The page starts with the direct launcher download from the `launcher-v2.5.0` tag, so the button works before JavaScript loads. The site checks for updates once per minute while visible, when returning to the tab, and when **Refresh downloads** is clicked. If a check fails, the links keep their last known launcher URLs.

Clicking the launcher download opens a thank-you dialog in the current page while the direct JAR download starts in the background. The dialog explains that Java 8 or newer opens the launcher.

## Discord

The header, mobile navigation, hero, download dialog, and footer link to the invite from Vibe's README: `https://dsc.gg/vibe-skidder-club`.

## Featured reviews

The four featured quotes are the exact reviews supplied by the website owner, attributed to **@heisthacks**. The profile links to [@heisthacksjp on YouTube](https://www.youtube.com/@heisthacksjp); its public channel avatar is bundled locally. These quotes are curated content in `js/app.js`, with no invented ratings, dates, or verification badges.

**Write a review** lets visitors compose feedback and opens a prefilled GitHub issue. The visitor signs in, reviews the draft, and publishes it themselves. Submissions do not automatically replace the four featured quotes.

## Skeet previews

The hero and playground share `js/skeet.js`, a browser port of Vibe's Skeet layout: the category icons, Minecraft glyphs, board geometry, colors, module rows, and animated accent. Website palettes leave the client preview's colors independent. See [asset sources](assets/skeet/README.md) for provenance and the browser-native color editor detail.

- Left click a module to toggle it; right click or click its `+` to expand settings.
- Middle click a module, then press a key to preview a binding. Escape clears it.
- Modes, booleans, sliders, ranges, strings, multiselects, colors, and opacity are editable.
- Search covers every category. Reset restores the defaults. The two GUI instances maintain independent state.

## Customization

- **Themes:** 49 palettes in `js/themes.js`: 24 dark, 24 with white backgrounds, and one animated rainbow. The selection persists locally.
- **Screenshots:** `js/galleries.js` lists the galleries and their pictures. The 1920x1080 WebP files are in `assets/screenshots/26.4/`.
- **Mottos:** The seven phrases in `MOTTOS` in `js/app.js` rotate with a typing effect. Update the accessible text in `index.html` when changing them. Reduced-motion preferences show a complete, static phrase.
- **Branding/copy/layout:** `index.html`, `styles.css`, and `css/updates.css`.
- **Fonts:** DM Sans and Space Grotesk load from Google Fonts with system fallbacks; the Skeet font is bundled locally.
- **Credits:** The footer includes the requested `Make with <3 by SkidderClub` text.

## Validation

```sh
node --test tests/*.test.mjs
```

Tests check the Legacy source reader, the bundled module list, setting bounds, release selection, and review validation. There is no install step for these checks.
