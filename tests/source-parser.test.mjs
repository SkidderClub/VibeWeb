import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseClient, splitArgs, stripComments } from "../js/source-parser.js";
import { latestDownloads, pickLauncher, parseReview } from "../js/github.js";

const fixture = (module) => ({
  "src/module/ModuleManager.java":
    "class ModuleManager { ModuleManager() { register(new SampleModule()); } }",
  "src/module/Category.java":
    'enum Category { COMBAT("Combat"), VISUAL("Visual"); }',
  "src/Vibe.java":
    'class Vibe { public static final String VERSION = "test"; }',
  "src/module/SampleModule.java": `public class SampleModule extends Module { ${module} public SampleModule() { super("Sample", "A sample", Category.COMBAT, Keyboard.KEY_NONE); } }`,
});

test("source reader handles nested calls, comments, and quoted commas without executing code", () => {
  assert.deepEqual(
    splitArgs('"a,b", Arrays.asList("a", "b"), () -> mode.is("x")'),
    ['"a,b"', 'Arrays.asList("a", "b")', '() -> mode.is("x")'],
  );
  assert.match(
    stripComments('"https://example.com" // ignored'),
    /https:\/\/example.com/,
  );
  const data = parseClient(
    fixture(
      'private final StringSetting name = addSetting(new StringSetting("Text", "hello, world", 24, () -> true));',
    ),
  );
  assert.equal(data.modules[0].settings[0].default, "hello, world");
  assert.equal(data.modules[0].settings[0].maxLength, 24);
});

test("source reader expands factories and nested profile settings", () => {
  const data = parseClient(
    fixture(`
    private final Profile p = new Profile("Friends", 0xD8FF00FF);
    private final ColorSetting accent = color("Accent", "Circle", 0xFFFF55FF);
    private ColorSetting color(String name, final String mode, int value) { return addSetting(new ColorSetting(name, value, () -> true)); }
    public final class Profile {
      private Profile(String prefix, int color) {
        fill = addSetting(new ColorSetting(prefix + " Fill", (color & 0x00FFFFFF) | 0x34000000));
        enabled = addSetting(new BooleanSetting(prefix + " Enabled", true));
      }
    }
  `),
  );
  const settings = data.modules[0].settings;
  assert.equal(settings.length, 3);
  assert.equal(settings.find((s) => s.name === "Friends Fill").alpha, 52);
  assert.equal(
    settings.find((s) => s.name === "Friends Fill").default,
    "#ff00ff",
  );
  assert.equal(settings.find((s) => s.name === "Accent").default, "#ff55ff");
});

test("ranges, mode overloads, collections, and conditional controls retain real values", () => {
  const data = parseClient(
    fixture(`
    private final RangeSetting reach = addSetting(new RangeSetting("Reach", 3.0D, 4.0D, 1.0D, 6.5D, .05D));
    private final ModeSetting mode = addSetting(new ModeSetting("Mode", "A", () -> active.isEnabled(), "A", "B"));
    private final MultiSelectSetting choices = addSetting(new MultiSelectSetting("Targets", Arrays.asList("Players", "Mobs"), Collections.singletonList("Players")));
  `),
  );
  const [range, mode, choices] = data.modules[0].settings;
  assert.deepEqual(range.default, [3, 4]);
  assert.equal(range.step, 0.05);
  assert.equal(range.max, 6.5);
  assert.deepEqual(mode.options, ["A", "B"]);
  assert.equal(mode.condition, "active.isEnabled()");
  assert.deepEqual(choices.options, ["Players", "Mobs"]);
  assert.deepEqual(choices.default, ["Players"]);
});

test("unsupported changes fail instead of publishing an incomplete snapshot", () => {
  assert.throws(
    () =>
      parseClient(
        fixture(
          'private final NumberSetting value = addSetting(new NumberSetting("Speed", unknown(), 0, 10, 1));',
        ),
      ),
    /Unresolved Java value/,
  );
  assert.throws(
    () =>
      parseClient(
        fixture(
          'private final FancySetting value = addSetting(new FancySetting("Fancy", true));',
        ),
      ),
    /Unsupported setting/,
  );
  assert.throws(
    () =>
      parseClient({
        ...fixture(""),
        "src/module/ModuleManager.java": "register(new MissingModule());",
      }),
    /Missing module/,
  );
});

test("the bundled snapshot has complete usable controls across every category", async () => {
  const data = JSON.parse(
    await readFile(new URL("../data/client.json", import.meta.url), "utf8"),
  );
  assert.match(data.sha, /^[a-f0-9]{40}$/);
  assert.ok(data.modules.length > 0);
  assert.ok(data.settingCount > 0);
  assert.equal(
    new Set(data.modules.map((module) => module.id)).size,
    data.modules.length,
  );
  assert.equal(
    data.settingCount,
    data.modules.reduce((n, m) => n + m.settings.length, 0),
  );
  for (const module of data.modules)
    assert.ok(
      data.categories.some((category) => category.id === module.category),
    );
  for (const module of data.modules)
    for (const setting of module.settings) {
      assert.ok(setting.name);
      if (setting.type === "number" || setting.type === "range") {
        for (const n of [].concat(setting.default))
          assert.ok(
            n >= setting.min && n <= setting.max,
            module.name + ": " + setting.name,
          );
      }
      if (setting.type === "mode")
        assert.ok(setting.options.includes(setting.default));
      if (setting.type === "multiselect")
        assert.ok(setting.default.every((x) => setting.options.includes(x)));
      if (setting.type === "color") {
        assert.match(setting.default, /^#[a-f0-9]{6}$/);
        assert.ok(setting.alpha >= 0 && setting.alpha <= 255);
      }
    }
  // Do not freeze module names or counts: upstream may legitimately remove or
  // rename them. Nested profile behavior is checked by the dedicated fixture.
});

test("launcher JAR selection skips prereleases, sources, and untrusted asset URLs", () => {
  const launcher = {
    name: "VibeLauncher.jar",
    browser_download_url:
      "https://github.com/SkidderClub/Vibe/releases/download/v1/VibeLauncher.jar",
  };
  const selected = pickLauncher([
    { prerelease: true, assets: [launcher] },
    {
      tag_name: "v1",
      assets: [{ ...launcher, name: "VibeLauncher-sources.jar" }, launcher],
    },
  ]);
  assert.equal(selected.version, "v1");
  assert.equal(selected.name, launcher.name);
  assert.equal(pickLauncher([{ assets: [] }]), null);
  assert.equal(
    pickLauncher([
      {
        assets: [
          {
            ...launcher,
            browser_download_url: "https://untrusted.example/download.zip",
          },
        ],
      },
    ]),
    null,
  );
});

test("only structured, moderated GitHub reviews are published", () => {
  const issue = {
    labels: [{ name: "vibe-review" }],
    body: "Rating: 4/5\n\n### Review\nA useful client with a lovely interface.\n\n### Client version\n0.0.5",
    html_url: "https://github.com/SkidderClub/Vibe/issues/1",
    user: { login: "player" },
  };
  assert.equal(parseReview(issue).rating, 4);
  assert.equal(
    parseReview(issue).text,
    "A useful client with a lovely interface.",
  );
  assert.equal(parseReview({ ...issue, labels: [] }), null);
  assert.equal(parseReview({ ...issue, pull_request: {} }), null);
  assert.equal(
    parseReview({
      ...issue,
      body: "Rating: 9/5\n\n### Review\nFake rating pretending to be valid.",
    }),
    null,
  );
});

test("launcher downloads always prefer the JAR over platform installers and ignore client mod prereleases", () => {
  const asset = (name) => ({
    name,
    browser_download_url: `https://github.com/SkidderClub/Vibe/releases/download/v2/${name}`,
  });
  const releases = [
    { tag_name: "draft", draft: true, assets: [asset("VibeLauncher.exe")] },
    {
      tag_name: "preview",
      prerelease: true,
      assets: [asset("VibeLauncher.exe")],
    },
    {
      tag_name: "v2",
      published_at: "2026-10-03T12:00:00Z",
      assets: [
        asset("VibeLauncher-sources.jar"),
        asset("VibeLauncher-javadoc.jar"),
        asset("VibeLauncher-dev.jar"),
        asset("VibeLauncher.exe"),
        asset("VibeLauncher.dmg"),
        asset("VibeLauncher.AppImage"),
        asset("VibeLauncher.zip"),
        asset("Vibe.jar"),
        asset("VibeLauncher.jar"),
      ],
    },
    {
      tag_name: "v1",
      published_at: "2026-10-02T12:00:00Z",
      assets: [asset("Vibe-1.8.9.jar")],
    },
  ];
  assert.equal(pickLauncher(releases).name, "VibeLauncher.jar");
  assert.equal(pickLauncher([]), null);
  assert.equal(
    pickLauncher([
      {
        name: "Vibe Client",
        prerelease: true,
        assets: [asset("Vibe-1.8.9.jar")],
      },
    ]),
    null,
  );
  assert.equal(
    pickLauncher([
      {
        prerelease: true,
        assets: [asset("Vibe-sources.zip"), asset("Vibe-mod.jar")],
      },
    ]),
    null,
  );
  assert.equal(
    pickLauncher([
      {
        assets: [
          {
            ...asset("VibeLauncher.jar"),
            browser_download_url: "https://untrusted.example/file.jar",
          },
        ],
      },
    ]),
    null,
  );
});

test("regular releases provide generically named launchers while newer mod prereleases never supply downloads or release links", async (t) => {
  const asset = (name, tag) => ({
    name,
    browser_download_url: `https://github.com/SkidderClub/Vibe/releases/download/${tag}/${name}`,
  });
  const release = {
    name: "Vibe 1.2",
    tag_name: "v1.2",
    html_url: "https://github.com/SkidderClub/Vibe/releases/tag/v1.2",
    published_at: "2026-10-20T12:00:00Z",
    draft: false,
    prerelease: false,
    assets: [asset("Vibe-sources.zip", "v1.2"), asset("Vibe.jar", "v1.2")],
  };
  const releases = [
    {
      ...release,
      tag_name: "mod-1.3",
      prerelease: true,
      published_at: "2026-10-25T12:00:00Z",
      assets: [asset("Vibe.jar", "mod-1.3")],
    },
    {
      ...release,
      tag_name: "draft",
      draft: true,
      published_at: "2026-10-24T12:00:00Z",
      assets: [asset("Vibe.exe", "draft")],
    },
    {
      ...release,
      tag_name: "v1.1",
      published_at: "2026-10-19T12:00:00Z",
      assets: [asset("Vibe.exe", "v1.1")],
    },
    release,
  ];
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(JSON.stringify(release)),
  );
  assert.equal(pickLauncher(releases).version, "v1.2");
  const result = await latestDownloads();
  assert.equal(
    fetch.mock.calls[0].arguments[0],
    "https://api.github.com/repos/SkidderClub/Vibe/releases/latest",
  );
  assert.equal(result.launcher.name, "Vibe.jar");
  assert.equal(result.launcher.version, "v1.2");
  assert.equal(
    result.launcher.browser_download_url,
    release.assets[1].browser_download_url,
  );
  assert.equal(result.release.html_url, release.html_url);
  assert.equal(
    pickLauncher([{ ...release, assets: [asset("Vibe.zip", "v1.2")] }]),
    null,
  );
  assert.equal(
    pickLauncher([{ ...release, assets: [asset("Vibe.tar.gz", "v1.2")] }]),
    null,
  );
});

test("a latest release without a launcher JAR never serves an older JAR", () => {
  const asset = (name) => ({
    name,
    browser_download_url: `https://github.com/SkidderClub/Vibe/releases/download/v1/${name}`,
  });
  assert.equal(
    pickLauncher([
      {
        tag_name: "v2",
        published_at: "2026-10-25T12:00:00Z",
        assets: [asset("Vibe.exe"), asset("Vibe-sources.jar")],
      },
      {
        tag_name: "v1",
        published_at: "2026-10-24T12:00:00Z",
        assets: [asset("VibeLauncher.jar")],
      },
    ]),
    null,
  );
});

test("no published regular release keeps the release-page fallback usable", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response('{"message":"Not Found"}', { status: 404 }),
  );
  assert.deepEqual(await latestDownloads(), { launcher: null, release: null });
});

test("source reader resolves grouped constants and delegating appearance constructors", () => {
  const data = parseClient(
    fixture(`
    private static final String FIRST="A", SECOND="B";
    private final MultiSelectSetting modes=addSetting(new MultiSelectSetting("Modes",Arrays.asList(FIRST,SECOND),Arrays.asList(FIRST)));
    private final Appearance normal=new Appearance("Visible",0xFF123456);
    private final Appearance friend=new Appearance("Friends ",1,"Visible",0xFF654321);
    private final class Appearance {
      private Appearance(String side,int argb){this("",0,side,argb);}
      private Appearance(String prefix,int profile,String side,int argb){
        side=prefix+side;
        java.util.function.BooleanSupplier selected=()->visibleFor(profile,"Chams");
        color=addSetting(new ColorSetting(side+" Color",argb,selected));
      }
    }
  `),
  );
  assert.deepEqual(data.modules[0].settings[0].options, ["A", "B"]);
  const colors = data.modules[0].settings.slice(1);
  assert.deepEqual(
    colors.map((s) => s.name),
    ["Visible Color", "Friends Visible Color"],
  );
  assert.equal(colors[1].default, "#654321");
  assert.equal(colors[1].condition, 'visibleFor(1,"Chams")');
  assert.notEqual(colors[0].variable, colors[1].variable);
});

test("composed settings expand looped gradients, enum choices, and constructor value overrides", () => {
  const sources = fixture(
    `private final Esp2DSettings twoD=new Esp2DSettings(s->addSetting(s),()->true);`,
  );
  sources["src/module/Esp2DSettings.java"] = `public final class Esp2DSettings {
    public Esp2DSettings(Consumer register,BooleanSupplier visible){this(register,visible,"");}
    public Esp2DSettings(Consumer register,BooleanSupplier visible,String keyPrefix){
      box=new Element("Box",Kind.BOX,"Top");
      bar=new Element("Armor",Kind.BAR,"Right");
      bar.color.setValue(0xFF64A8FF);
      gradient=new Gradient(keyPrefix+"Gradient",visible);
    }
    private final class Element {
      private Element(String title,Kind kind,String side){
        prefix=title+" ";
        width=add(new NumberSetting(prefix+"Width",kind==Kind.BOX?1.5:2,.5,12,.25));
        position=add(new ModeSetting(prefix+"Position",side,kind==Kind.BAR?new String[]{"Left","Top","Bottom","Right"}:new String[]{"Top","Bottom"}));
        color=add(new ColorSetting(prefix+"Color",0xFFFFFFFF));
      }
    }
    private final class Gradient {
      private Gradient(String prefix,BooleanSupplier visible){
        int[] defaults={0xFF00FF00,0xFFFF0000,0xFF0000FF};
        for(int i=0;i<3;i++){
          final int stop=i;
          colors.add(add(new ColorSetting(prefix+" Stop "+(i+1),defaults[i],visible)));
          positions.add(add(new NumberSetting(prefix+" Position "+(i+1),Math.min(1,i*.5),0,1,.01,visible)));
        }
      }
    }
  }`;
  const settings = parseClient(sources).modules[0].settings;
  assert.equal(settings.length, 12);
  assert.equal(settings.find((s) => s.name === "Box Width").default, 1.5);
  assert.equal(settings.find((s) => s.name === "Armor Width").default, 2);
  assert.equal(
    settings.find((s) => s.name === "Armor Color").default,
    "#64a8ff",
  );
  assert.deepEqual(settings.find((s) => s.name === "Armor Position").options, [
    "Left",
    "Top",
    "Bottom",
    "Right",
  ]);
  assert.equal(
    settings.find((s) => s.name === "Gradient Position 3").default,
    1,
  );
  assert.equal(
    settings.find((s) => s.name === "Gradient Stop 2").default,
    "#ff0000",
  );
});
