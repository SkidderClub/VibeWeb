import { latestDownloads, REPO_URL } from "./github.js";
import { THEMES, findTheme } from "./themes.js";
import { SkeetGUI } from "./skeet.js";
import { GALLERIES } from "./galleries.js";

const $ = (selector) => document.querySelector(selector),
  $$ = (selector) => [...document.querySelectorAll(selector)];
function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}
function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
let toastTimer;
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $("#toast").hidden = true;
  }, 2600);
}
let currentTheme = findTheme(readStorage("vibe-theme")).id;
const themeGroups = {
  inline: findTheme(currentTheme).mode,
  dialog: findTheme(currentTheme).mode,
};
function renderThemes(place) {
  const holder = $(place === "inline" ? "#inline-themes" : "#all-themes"),
    mode = themeGroups[place];
  const themes = THEMES.filter((t) => t.mode === mode);
  holder.replaceChildren(
    ...(place === "inline" ? themes.slice(0, 8) : themes).map((theme) => {
      const button = node(
        "button",
        "theme-tile" + (theme.id === currentTheme ? " active" : ""),
      );
      button.dataset.theme = theme.id;
      button.dataset.mode = theme.mode;
      button.setAttribute("aria-label", theme.name + " color theme");
      button.setAttribute("aria-pressed", String(theme.id === currentTheme));
      button.style.setProperty("--swatch", theme.swatch);
      button.style.setProperty(
        "--swatch-secondary",
        theme.mode === "light" ? theme.swatch + "88" : theme.secondary,
      );
      const swatch = node("span", "swatch");
      swatch.append(icon("check"));
      button.append(
        swatch,
        node(
          "span",
          "",
          theme.mode === "light"
            ? theme.name.replace(" Light", "")
            : theme.name,
        ),
      );
      button.addEventListener("click", () => applyTheme(theme.id, true));
      return button;
    }),
  );
  holder.classList.toggle("rainbow-grid", mode === "rainbow");
  $$(`[data-theme-tabs="${place}"] [data-theme-mode]`).forEach((button) =>
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.themeMode === mode),
    ),
  );
}
function applyTheme(id, announce = false) {
  const theme = findTheme(id),
    root = document.documentElement;
  currentTheme = theme.id;
  root.dataset.mode = theme.mode;
  root.dataset.theme = theme.id;
  root.style.setProperty(
    "--accent",
    theme.mode === "rainbow"
      ? "hsl(var(--spectrum-hue) 92% 73%)"
      : theme.accent,
  );
  root.style.setProperty(
    "--accent-2",
    theme.mode === "rainbow"
      ? "hsl(calc(var(--spectrum-hue) + 90) 90% 60%)"
      : theme.secondary,
  );
  root.style.setProperty(
    "--accent-rgb",
    theme.accent
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16))
      .join(","),
  );
  $$("[data-theme]").forEach((button) => {
    if (button === root) return;
    const selected = button.dataset.theme === theme.id;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  $$(".current-theme-name").forEach((el) => {
    el.textContent = theme.name;
  });
  $('meta[name="theme-color"]').content =
    theme.mode === "light" ? "#ffffff" : "#0b0d0b";
  const saved = saveStorage("vibe-theme", theme.id);
  $(".theme-saved").replaceChildren(
    document.createTextNode(saved ? "SAVED LOCALLY" : "THIS SESSION"),
    icon("check"),
  );
  if (themeGroups.inline !== theme.mode) {
    themeGroups.inline = theme.mode;
    renderThemes("inline");
  }
  if (announce) toast(theme.name + " theme selected");
}
$$("[data-theme-tabs]").forEach((tabs) =>
  tabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-theme-mode]");
    if (!button) return;
    themeGroups[tabs.dataset.themeTabs] = button.dataset.themeMode;
    renderThemes(tabs.dataset.themeTabs);
  }),
);
renderThemes("inline");
renderThemes("dialog");
applyTheme(currentTheme);
$$("[data-open-themes]").forEach((button) =>
  button.addEventListener("click", () => {
    themeGroups.dialog = findTheme(currentTheme).mode;
    renderThemes("dialog");
    $("#theme-dialog").showModal();
  }),
);
$(".mobile-menu-button").addEventListener("click", () => {
  const open = $("#mobile-nav").hidden;
  $("#mobile-nav").hidden = !open;
  $(".mobile-menu-button").setAttribute("aria-expanded", String(open));
  $(".mobile-menu-button").setAttribute(
    "aria-label",
    open ? "Close navigation" : "Open navigation",
  );
});
$$("#mobile-nav a").forEach((link) =>
  link.addEventListener("click", () => {
    $("#mobile-nav").hidden = true;
    $(".mobile-menu-button").setAttribute("aria-expanded", "false");
  }),
);

const MOTTOS = [
  "Start vibeing now",
  "Don't worry, Astra will take care of your problems",
  "Get good get Vibe",
  "Welcome to Vibe",
  "Why Vape when Vibe",
  "Don't make any mistakes",
  "no mistakes allowed",
];
let mottoIndex = 0,
  letter = 0,
  deleting = false,
  typingTimer;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
function typeMotto() {
  if (document.hidden) return;
  const message = MOTTOS[mottoIndex];
  if (reducedMotion.matches) {
    $("#typed-motto").textContent = message;
    $("#motto-count").textContent =
      String(mottoIndex + 1).padStart(2, "0") +
      " / " +
      String(MOTTOS.length).padStart(2, "0");
    return;
  }
  letter += deleting ? -1 : 1;
  $("#typed-motto").textContent = message.slice(0, letter);
  $("#motto-count").textContent =
    String(mottoIndex + 1).padStart(2, "0") +
    " / " +
    String(MOTTOS.length).padStart(2, "0");
  let delay = deleting ? 25 : 55;
  if (!deleting && letter === message.length) {
    deleting = true;
    delay = 2400;
  } else if (deleting && letter === 0) {
    deleting = false;
    mottoIndex = (mottoIndex + 1) % MOTTOS.length;
    delay = 400;
  }
  typingTimer = setTimeout(typeMotto, delay);
}
function resumeTyping() {
  clearTimeout(typingTimer);
  if (!document.hidden) typeMotto();
}
document.addEventListener("visibilitychange", resumeTyping);
reducedMotion.addEventListener("change", resumeTyping);
typeMotto();

let client = null;
const playground = new SkeetGUI($("#skeet-window"), {
  id: "playground",
  onChange: (state) => {
    $("#category-title").textContent = state.category;
    $("#module-summary").textContent =
      `${state.shown} modules shown, ${state.enabled} enabled`;
  },
});
const heroGUI = new SkeetGUI($("#hero-skeet"), { id: "hero" });
function renderClient(data) {
  client = data;
  playground.setClient(data);
  heroGUI.setClient(data);
  $$("[data-version]").forEach((el) => {
    el.textContent = data.version;
  });
  $$("[data-module-count]").forEach((el) => {
    el.textContent = data.modules.length;
  });
  $("#source-link").href = `${REPO_URL}/tree/${data.sha}`;
}
$("#module-search").addEventListener("input", (event) =>
  playground.search(event.target.value),
);
$("#show-all-settings").addEventListener("change", (event) =>
  playground.allSettings(event.target.checked),
);
$("#skeet-window").addEventListener("skeet-category-change", () => {
  $("#module-search").value = "";
});
$("#reset-demo").addEventListener("click", () => {
  playground.reset();
  toast("Playground reset");
});
document.addEventListener("keydown", (event) => {
  if (
    event.key === "/" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !["INPUT", "TEXTAREA", "SELECT"].includes(
      document.activeElement?.tagName,
    ) &&
    !$("dialog[open]")
  ) {
    event.preventDefault();
    $("#module-search").focus();
  }
});

function syncStatus(message, healthy = true) {
  const dot = node("span", "status-dot");
  if (!healthy) dot.style.background = "#8b927f";
  $("#sync-status").replaceChildren(dot, document.createTextNode(message));
}
async function loadClient() {
  try {
    const response = await fetch("data/client.json");
    if (!response.ok) throw new Error("Module list unavailable");
    renderClient(await response.json());
    syncStatus(
      `${client.modules.length} modules and ${client.settingCount} settings from Vibe ${client.version}`,
    );
  } catch (error) {
    $("#skeet-window").replaceChildren(
      node("p", "empty-search", "The modules could not load. Reload the page."),
    );
    syncStatus("The modules could not load", false);
    console.warn(error.message);
  }
}
loadClient();

function galleryPanel({ id, title }) {
  const panel = node("article", "showcase-panel");
  panel.id = id;
  const header = node("header", "showcase-panel-header");
  header.append(node("h3", "", title), node("span", "gallery-counter"));
  const select = node("select", "gallery-select");
  select.setAttribute("aria-label", title + " screenshot");
  const wrap = node("div", "showcase-image-wrap"),
    open = node("button", "showcase-open"),
    image = node("img", "showcase-image");
  image.loading = "lazy";
  image.width = 1920;
  image.height = 1080;
  open.append(image);
  const arrows = [
    ["prev", "Previous", "‹"],
    ["next", "Next", "›"],
  ].map(([side, label, sign]) => {
    const button = node(
      "button",
      `showcase-${side} gallery-arrow ${side}`,
      sign,
    );
    button.setAttribute("aria-label", `${label} ${title} screenshot`);
    return button;
  });
  const zoom = node("span", "showcase-zoom");
  zoom.append(icon("external"));
  wrap.append(open, ...arrows, zoom);
  const caption = node("div", "showcase-image-caption");
  caption.append(
    node("strong", "showcase-image-name"),
    node("span", "", "Click to enlarge"),
  );
  panel.append(
    header,
    select,
    wrap,
    caption,
    node("div", "showcase-thumbnails"),
  );
  return panel;
}
function openLightbox(item) {
  $("#lightbox-image").src = item.path;
  $("#lightbox-image").alt = item.name + " in Vibe 26.4";
  $("#lightbox-caption").textContent = item.name;
  $("#lightbox").showModal();
}
GALLERIES.forEach((gallery) => {
  const panel = galleryPanel(gallery),
    list = gallery.items.map(([file, name]) => ({
      name,
      path: `assets/screenshots/26.4/${file}.webp`,
    })),
    select = panel.querySelector("select"),
    image = panel.querySelector(".showcase-image");
  let index = 0;
  list.forEach((item, i) => {
    const option = node("option", "", item.name);
    option.value = i;
    select.append(option);
  });
  const thumbnails = list.map((item, i) => {
    const button = node("button", "showcase-thumbnail");
    button.setAttribute("aria-label", "Preview " + item.name);
    const image = node("img");
    image.src = item.path;
    image.alt = "";
    image.loading = "lazy";
    image.width = 100;
    image.height = 54;
    button.append(image, node("span", "", item.name));
    button.addEventListener("click", () => show(i));
    return button;
  });
  panel.querySelector(".showcase-thumbnails").append(...thumbnails);
  $(".showcase-grid").append(panel);
  function show(next) {
    index = (next + list.length) % list.length;
    const item = list[index];
    select.value = index;
    image.src = item.path;
    image.alt = item.name + " in Vibe 26.4";
    panel.querySelector(".showcase-image-name").textContent = item.name;
    panel
      .querySelector(".showcase-open")
      .setAttribute("aria-label", "Enlarge " + item.name + " screenshot");
    panel.querySelector(".gallery-counter").textContent =
      String(index + 1).padStart(2, "0") +
      " / " +
      String(list.length).padStart(2, "0");
    thumbnails.forEach((button, i) => {
      button.classList.toggle("active", i === index);
      button.setAttribute("aria-pressed", String(i === index));
    });
  }
  select.addEventListener("change", () => show(Number(select.value)));
  panel
    .querySelector(".showcase-prev")
    .addEventListener("click", () => show(index - 1));
  panel
    .querySelector(".showcase-next")
    .addEventListener("click", () => show(index + 1));
  panel
    .querySelector(".showcase-open")
    .addEventListener("click", () => openLightbox(list[index]));
  image.addEventListener("error", () => {
    panel.querySelector(".showcase-image-name").textContent =
      "This picture could not load";
  });
  show(0);
});

let downloading = false;
async function loadDownload() {
  if (downloading) return;
  downloading = true;
  try {
    const { launcher } = await latestDownloads();
    if (!launcher) {
      $("#launcher-status").textContent =
        "VibeLauncher.jar 2.5.0";
      return;
    }
    $("#launcher-download").href = launcher.browser_download_url;
    $("#latest-release").href = launcher.releaseUrl;
    $("#launcher-status").textContent =
      `${launcher.name} ${launcher.version.replace("launcher-v", "")}, ${(launcher.size / 1024 / 1024).toFixed(1)} MB`;
  } catch {
    $("#launcher-status").textContent =
      "Could not check for a newer version. The download still works.";
  } finally {
    downloading = false;
  }
}
loadDownload();
setInterval(() => {
  if (!document.hidden) loadDownload();
}, 60 * 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) loadDownload();
});
$("#refresh-downloads").addEventListener("click", () => loadDownload());

const suppliedReviews = [
  "+rep best client of all time",
  "+rep dev knows what they are doing, high quality development team",
  "+rep very good client, high quality, no virus",
  "+rep very nice development team + its free",
];
$("#reviews-list").replaceChildren(
  ...suppliedReviews.map((review) => {
    const card = node("article", "review-card");
    card.append(
      node("div", "review-rep", "+rep"),
      node("blockquote", "", review),
    );
    const author = node("a", "review-author");
    author.href = "https://www.youtube.com/@heisthacksjp";
    author.target = "_blank";
    author.rel = "noopener noreferrer";
    const avatar = node("img");
    avatar.src = "assets/reviews/heisthack.jpg";
    avatar.alt = "";
    avatar.width = 38;
    avatar.height = 38;
    avatar.loading = "lazy";
    const name = node("span", "", "@heisthacks");
    name.append(node("small", "", "Vibe community"));
    author.append(avatar, name, icon("external"));
    card.append(author);
    return card;
  }),
);

$("#write-review").addEventListener("click", () =>
  $("#review-dialog").showModal(),
);
$("#review-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const review = $("#review-text").value.trim();
  if (review.length < 20) {
    $("#review-text").setCustomValidity("Please write at least 20 characters.");
    $("#review-text").reportValidity();
    return;
  }
  const rating = $("#review-rating").value;
  const body = `Rating: ${rating}/5\n\n### Review\n${review}\n\n### Client version\n${client?.version || "Not specified"}\n\nSubmitted via the Vibe website.`;
  const params = new URLSearchParams({
    title: `[Review] ${rating}/5 for Vibe`,
    body,
  });
  // Navigate in the same tab so popup blockers cannot discard the review draft.
  window.location.assign(`${REPO_URL}/issues/new?${params}`);
});
$("#review-text").addEventListener("input", () =>
  $("#review-text").setCustomValidity(""),
);

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting)
          $$(".desktop-nav a").forEach((link) =>
            link.classList.toggle(
              "active",
              link.hash === "#" + entry.target.id,
            ),
          );
      }),
    { rootMargin: "-15% 0px -60% 0px" },
  );
  $$("main section[id]").forEach((section) => observer.observe(section));
}
