package dev.vibe.fabric.screen;

import static com.mojang.blaze3d.platform.InputConstants.*;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.mojang.authlib.GameProfile;
import dev.vibe.fabric.VibeFabric;
import dev.vibe.fabric.module.Modules;
import dev.vibe.game.slots.SlotEconomy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractButton;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.client.input.MouseButtonInfo;
import net.minecraft.client.player.RemotePlayer;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Exports the module list and the screenshots for skidderclub.xyz.
 *
 * Setup in a separate clone of SkidderClub/Vibe:
 * 1. Copy this file to fabric/src/gametest/java/dev/vibe/fabric/screen/.
 * 2. In FabricSmokeTest, after the "vibe-home" screenshot, add
 *    if (System.getProperty("vibe.websiteOut") != null) { dev.vibe.fabric.screen.WebsiteShots.verify(context); return; }
 * 3. At the end of fabric/build.gradle, add
 *    if (project.hasProperty('websiteOut')) {
 *        tasks.named('runClientGameTest') {
 *            systemProperty 'vibe.websiteOut', project.property('websiteOut')
 *            systemProperty 'vibe.websiteOnly', project.findProperty('websiteOnly') ?: ''
 *        }
 *    }
 */
public final class WebsiteShots {
    private static final Path OUT = Path.of(System.getProperty("vibe.websiteOut"));
    private static final Set<String> ONLY = Set.of(System.getProperty("vibe.websiteOnly", "").split(","));
    private interface Step { void run() throws Exception; }

    private static boolean wants(String group) { return ONLY.contains("") || ONLY.contains(group); }

    private static void attempt(String name, Step step) {
        try { step.run(); System.out.println("WEBSHOT ok " + name); }
        catch (Throwable t) { System.out.println("WEBSHOT FAIL " + name + " " + t); t.printStackTrace(); }
    }

    private static void shot(ClientGameTestContext context, String name) {
        context.runOnClient(c -> { c.gui.toastManager().clear(); c.gui.hud.getChat().clearMessages(true); });
        context.waitTick();
        Path png = context.takeScreenshot(name);
        try {
            var image = javax.imageio.ImageIO.read(png.toFile());
            var rgb = new java.awt.image.BufferedImage(image.getWidth(), image.getHeight(), java.awt.image.BufferedImage.TYPE_INT_RGB);
            // The frame buffer keeps leftover alpha that would darken text when it is blended.
            for (int y = 0; y < image.getHeight(); y++) for (int x = 0; x < image.getWidth(); x++) rgb.setRGB(x, y, image.getRGB(x, y));
            var writer = javax.imageio.ImageIO.getImageWritersByFormatName("webp").next();
            var param = writer.getDefaultWriteParam();
            param.setCompressionMode(javax.imageio.ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionType("Lossy");
            param.setCompressionQuality(.9f);
            Files.createDirectories(OUT);
            Files.deleteIfExists(OUT.resolve(name + ".webp"));
            try (var stream = new javax.imageio.stream.FileImageOutputStream(OUT.resolve(name + ".webp").toFile())) {
                writer.setOutput(stream);
                writer.write(null, new javax.imageio.IIOImage(rgb, null, null), param);
            }
            Files.delete(png);
        } catch (Exception e) { throw new RuntimeException(e); }
    }

    public static void verify(ClientGameTestContext context) {
        if (wants("data")) attempt("data", () -> context.runOnClient(WebsiteShots::dump));
        if (ONLY.equals(Set.of("data"))) return;
        var m = VibeFabric.MODULES;
        context.runOnClient(c -> { c.getWindow().setWindowed(1920, 1080); c.options.guiScale().set(2); c.resizeGui(); });
        context.waitFor(c -> c.getWindow().getWidth() >= 1900, 100);
        context.getInput().setCursorPos(2, 2);
        if (wants("menu")) menus(context);
        if (wants("casino")) attempt("casino", () -> casino(context));
        if (wants("games")) attempt("games", () -> games(context));
        if (!(wants("themes") || wants("tools") || wants("hud") || wants("world") || wants("weapons"))) return;
        try (var session = context.worldBuilder().setUseConsistentSettings(false)
                .adjustSettings(ui -> { ui.setSeed("vibe"); ui.setAllowCommands(true);
                    ui.setGameMode(net.minecraft.client.gui.screens.worldselection.WorldCreationUiState.SelectedGameMode.CREATIVE); }).create()) {
            context.waitFor(c -> c.player != null && c.gui.screen() == null, 1200);
            var server = session.getServer();
            server.runCommand("difficulty peaceful");
            server.runCommand("gamerule advance_time false");
            server.runCommand("gamerule advance_weather false");
            server.runCommand("gamerule send_command_feedback false");
            server.runCommand("weather clear");
            server.runCommand("time set 2500");
            var at = server.computeOnServer(s -> {
                var level = s.overworld();
                var found = level.findClosestBiome3d(b -> b.is(net.minecraft.world.level.biome.Biomes.CHERRY_GROVE),
                        new BlockPos(0, 90, 0), 6400, 64, 64);
                var p = found == null ? new BlockPos(0, 90, 0) : found.getFirst();
                level.getChunk(p.getX() >> 4, p.getZ() >> 4);
                int y = level.getHeight(net.minecraft.world.level.levelgen.Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, p.getX(), p.getZ());
                return new BlockPos(p.getX(), y, p.getZ());
            });
            System.out.println("WEBSHOT at " + at);
            server.runCommand("tp @a " + (at.getX() + .5) + " " + at.getY() + " " + (at.getZ() + .5) + " 0 5");
            context.waitFor(c -> c.player.blockPosition().distManhattan(at) < 40, 400);
            session.getConnection().waitForChunksRender();
            context.waitTicks(80);
            context.runOnClient(c -> {
                c.gui.hud.getChat().clearMessages(true);
                for (var module : List.of(m.sprint, m.keepSprint, m.noBob, m.fullbright, m.noHurtCam, m.combat.leftClicker.module))
                    module.enabled().set("On");
            });
            context.runOnClient(c -> c.gui.hud.getChat().clearMessages(true));
            context.waitTicks(80);
            if (wants("themes")) themes(context);
            if (wants("tools")) tools(context);
            if (wants("hud")) attempt("hud", () -> hud(context, server));
            if (wants("world")) attempt("world", () -> world(context, server, at));
            if (wants("weapons")) attempt("weapons", () -> weapons(context, server));
        }
    }

    private static void menus(ClientGameTestContext context) {
        var m = VibeFabric.MODULES;
        for (String[] look : new String[][]{{"Lavalamp", "Dark", "Home"}, {"Lavalamp", "Light", "HomeLight"}, {"Minimalistic", "Dark", "HomeMinimalistic"},
                {"Skeet", "Dark", "HomeSkeet"}, {"Windows XP", "Dark", "HomeWindowsXP"}, {"Windows 8", "Dark", "HomeWindows8"}, {"Wii", "Dark", "HomeWii"}})
            attempt(look[2], () -> {
                context.runOnClient(c -> { m.menuStyle.set(look[0]); m.menuAppearance.set(look[1]); c.gui.setScreen(new VibeHome()); });
                context.waitTicks(40);
                shot(context, look[2]);
            });
        context.runOnClient(c -> { m.menuStyle.set("Lavalamp"); m.menuAppearance.set("Dark"); });
        screen(context, "BackgroundGallery", () -> new BackgroundGallery(new VibeHome()));
        screen(context, "MenuThemes", () -> new MenuThemeScreen(new VibeHome()));
        context.runOnClient(c -> c.gui.setScreen(new VibeHome()));
        context.waitTicks(10);
    }

    private static void screen(ClientGameTestContext context, String name, java.util.function.Supplier<net.minecraft.client.gui.screens.Screen> made) {
        attempt(name, () -> {
            context.runOnClient(c -> c.gui.setScreen(made.get()));
            context.waitTicks(35);
            shot(context, name);
        });
    }

    private static void themes(ClientGameTestContext context) {
        var m = VibeFabric.MODULES;
        context.runOnClient(c -> VibeFabric.HUD.elements.forEach(e -> e.shown.set("Off")));
        for (String theme : m.theme.choices()) attempt("theme " + theme, () -> {
            context.runOnClient(c -> { m.theme.set(theme); c.gui.setScreen(new ClickGui(null)); });
            context.waitTicks(25);
            String file = "Click" + theme.replace(" ", "");
            shot(context, file);
            context.runOnClient(c -> press(c, shownModule(c, m.combat.killAura.module.name()), theme.equals("Augustus Latest") ? 1 : 3));
            context.waitTicks(20);
            shot(context, file + "-Settings");
            context.runOnClient(c -> c.gui.setScreen(null));
        });
        context.runOnClient(c -> m.theme.set("Lavalamp"));
    }

    private static String shownModule(Minecraft c, String wanted) {
        var names = c.gui.screen().children().stream().filter(AbstractButton.class::isInstance).map(AbstractButton.class::cast)
                .map(b -> b.getMessage().getString().toLowerCase(Locale.ROOT)).toList();
        if (names.contains(wanted.toLowerCase(Locale.ROOT))) return wanted;
        return VibeFabric.MODULES.all.stream().filter(x -> x.options().size() > 3 && names.contains(x.name().toLowerCase(Locale.ROOT)))
                .findFirst().orElseThrow(() -> new AssertionError("No module row")).name();
    }

    private static void tools(ClientGameTestContext context) {
        var m = VibeFabric.MODULES;
        context.runOnClient(c -> {
            VibeFabric.FRIENDS.getClass();
            m.players.modes.set("2D,Skeletal");
        });
        screen(context, "ESPEditor", () -> new EspEditorScreen(null));
        screen(context, "TargetManager", () -> new TargetManagerScreen(null, m.targets));
        attempt("BuildManager", () -> {
            context.runOnClient(c -> { m.builder.edit(house(), "Cottage"); c.gui.setScreen(new BuildManagerScreen(null, m.builder)); });
            context.waitTicks(40);
            shot(context, "BuildManager");
        });
        screen(context, "BedDefense", () -> new DefenseScreen(null, m.world.bed));
        screen(context, "InventoryEditor", () -> new InventoryEditorScreen(null));
        screen(context, "KeybindEditor", () -> new KeybindScreen(null));
        attempt("ConfigEditor", () -> {
            context.runOnClient(c -> c.gui.setScreen(new ConfigEditorScreen(null)));
            context.runOnClient(c -> {
                try { for (String name : List.of("Bedwars", "Crystal PVP", "Survival")) VibeFabric.saveProfile(name); }
                catch (java.io.IOException e) { throw new RuntimeException(e); }
            });
            context.waitTicks(4);
            context.runOnClient(c -> c.gui.setScreen(new ConfigEditorScreen(null)));
            context.waitTicks(30);
            context.runOnClient(c -> press(c, "Crystal PVP.json", 1));
            context.waitTicks(10);
            shot(context, "ConfigEditor");
        });
        attempt("FriendEditor", () -> {
            for (String[] friend : new String[][]{{"VibeGhost", "Ghost"}, {"PreviewPlayer", "Preview"}, {"VibeFriend", "Teammate"}}) {
                context.runOnClient(c -> {
                    if (!(c.gui.screen() instanceof FriendScreen)) c.gui.setScreen(new FriendScreen(null));
                    var in = c.gui.screen().children().stream().filter(EditBox.class::isInstance).map(EditBox.class::cast).toList();
                    in.get(0).setValue(friend[0]);
                    in.get(1).setValue(friend[1]);
                    press(c, "Add", 1);
                });
                context.waitTicks(4);
            }
            context.waitTicks(30);
            shot(context, "FriendEditor");
        });
        attempt("Cosmetics", () -> {
            context.runOnClient(c -> { c.gui.setScreen(null); m.all.stream().filter(x -> x.name().equals("Cosmetics Editor")).findFirst().orElseThrow().enabled().set("On"); });
            context.waitForScreen(CosmeticsEditorScreen.class);
            context.waitTicks(30);
            shot(context, "CosmeticsPresets");
            cosmetic(context, 900, 490, 250, 150);
            context.waitTicks(60);
            cosmetic(context, 1010, 575, 550, 120);
            context.waitTicks(60);
            shot(context, "CosmeticsEditor");
        });
        context.runOnClient(c -> c.gui.setScreen(null));
    }

    private static void cosmetic(ClientGameTestContext context, int w, int h, int x, int y) {
        context.runOnClient(c -> {
            var s = c.gui.screen();
            float scale = Math.min(1, Math.min((s.width - 16f) / w, (s.height - 20f) / h));
            s.mouseClicked(mouse((s.width - w * scale) / 2 + x * scale, (s.height - h * scale) / 2 + y * scale, 1), false);
        });
    }

    private static RemotePlayer dummy(Minecraft c, int id, String name, double side, double ahead) {
        var player = new RemotePlayer(c.level, new GameProfile(new UUID(0x4000L, 0x8000000000000000L + id), name));
        player.setId(id);
        double yaw = Math.toRadians(c.player.getYRot());
        double x = c.player.getX() - Math.sin(yaw) * ahead + Math.cos(yaw) * side, z = c.player.getZ() + Math.cos(yaw) * ahead + Math.sin(yaw) * side;
        int y = c.level.getHeight(net.minecraft.world.level.levelgen.Heightmap.Types.MOTION_BLOCKING_NO_LEAVES, (int)Math.floor(x), (int)Math.floor(z));
        player.setPos(x, y, z);
        player.setYRot(c.player.getYRot() + 180);
        player.setYHeadRot(c.player.getYRot() + 180);
        player.yBodyRot = c.player.getYRot() + 180;
        c.level.addEntity(player);
        return player;
    }

    private static void items(net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext server) {
        var items = List.of("diamond_sword", "bow", "golden_apple 16", "diamond_pickaxe", "ender_pearl 12", "end_crystal 32", "obsidian 64", "oak_planks 64", "water_bucket");
        for (int i = 0; i < items.size(); i++) server.runCommand("item replace entity @a hotbar." + i + " with minecraft:" + items.get(i));
        server.runCommand("item replace entity @a weapon.offhand with minecraft:totem_of_undying");
        var armor = List.of("head diamond_helmet", "chest diamond_chestplate", "legs diamond_leggings", "feet diamond_boots");
        for (String piece : armor) server.runCommand("item replace entity @a armor." + piece.replace(" ", " with minecraft:"));
    }

    private static void hud(ClientGameTestContext context, net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext server) {
        var m = VibeFabric.MODULES;
        items(server);
        server.runCommand("gamemode survival @a");
        context.runOnClient(c -> { for (var x : List.of(m.players.module, m.visuals.ambience)) x.enabled().set("Off"); });
        context.waitTicks(20);
        attempt("HUDPresets", () -> {
            context.runOnClient(c -> c.gui.setScreen(new HudPresetScreen(null)));
            context.waitTicks(40);
            shot(context, "HUDPresets");
            context.runOnClient(c -> { VibeFabric.endHudPreview(false); c.gui.setScreen(null); });
        });
        for (var preset : HudPresets.values()) attempt("hud " + preset.title, () -> {
            context.runOnClient(c -> {
                m.theme.set(m.theme.choices().contains(preset.title) ? preset.title : "Lavalamp");
                c.gui.setScreen(new HudPresetScreen(null));
            });
            context.waitTicks(10);
            context.runOnClient(c -> press(c, preset.title, 1));
            context.waitTicks(4);
            context.runOnClient(c -> press(c, "Apply", 1));
            context.waitTicks(4);
            context.runOnClient(c -> {
                c.gui.setScreen(null);
                c.gui.hud.getChat().clearMessages(true);
                var target = c.level.getEntity(264100) instanceof RemotePlayer p ? p : dummy(c, 264100, "VibePreview", .6, 4);
                VibeFabric.HUD.recordAttack(c, target);
                VibeFabric.HUD.notifyToggle("Scaffold", true);
                VibeFabric.HUD.notifyToggle("ESP", true);
            });
            context.waitTicks(16);
            shot(context, "HUD" + preset.title.replace(" ", ""));
            context.waitTicks(80);
        });
        attempt("HUDEditor", () -> {
            context.runOnClient(c -> {
                m.theme.set("Lavalamp");
                c.gui.setScreen(new HudPresetScreen(null)); });
            context.waitTicks(6);
            context.runOnClient(c -> press(c, "Vibe", 1));
            context.waitTicks(3);
            context.runOnClient(c -> press(c, "Apply", 1));
            context.waitTicks(3);
            context.runOnClient(c -> c.gui.setScreen(new PreviewHudEditor(null, null)));
            context.waitTicks(30);
            shot(context, "HUDEditor");
            context.runOnClient(c -> c.gui.setScreen(new FullHudEditor(null, null)));
            context.waitTicks(30);
            shot(context, "HUDEditorFull");
            context.runOnClient(c -> c.gui.setScreen(null));
        });
        attempt("Calculator", () -> {
            context.runOnClient(c -> { m.theme.set("Lavalamp"); c.gui.setScreen(new net.minecraft.client.gui.screens.inventory.InventoryScreen(c.player)); });
            context.waitTicks(25);
            shot(context, "Inventory");
            context.runOnClient(c -> c.gui.setScreen(null));
        });
    }

    private static void world(ClientGameTestContext context, net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext server, BlockPos at) {
        var m = VibeFabric.MODULES;
        items(server);
        context.runOnClient(c -> { VibeFabric.HUD.elements.forEach(e -> e.shown.set("Off")); var old = c.level.getEntity(264100); if (old != null) old.discard();
            m.players.module.enabled().set("On"); });
        for (String mode : List.of("2D,Skeletal", "N an o", "ShaderFire", "ShaderGlass", "ShaderGlow", "ShaderWaves")) attempt("esp " + mode, () -> {
            context.runOnClient(c -> {
                m.players.modes.set(mode);
                if (c.level.getEntity(264201) == null) { dummy(c, 264201, "VibeGhost", -2.2, 5.5); dummy(c, 264202, "VibePreview", .4, 4.6); dummy(c, 264203, "VibeFriend", 2.8, 6.5); }
            });
            context.waitTicks(30);
            shot(context, "ESP" + mode.replaceAll("[ ,]|Shader", ""));
        });
        attempt("phone", () -> {
            context.runOnClient(c -> m.phone.module.enabled().set("On"));
            context.waitTicks(40);
            shot(context, "Phone");
            context.runOnClient(c -> { m.phone.module.enabled().set("Off"); c.gui.setScreen(null); });
        });
        attempt("aurora", () -> {
            server.runCommand("time set 18000");
            context.runOnClient(c -> {
                m.fullbright.enabled().set("Off");
                m.visuals.ambience.enabled().set("On");
                for (var o : m.visuals.ambience.options()) {
                    if (o.label().equals("Effects")) o.set("Time,Custom Moon,Polar Lights,Shooting Stars");
                    if (o.label().equals("Time Mode")) o.set("Midnight");
                }
            });
            context.waitTicks(40);
            shot(context, "Ambience");
        });
    }

    private static void weapons(ClientGameTestContext context, net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext server) {
        var v = VibeFabric.MODULES.visuals;
        var s = v.animation;
        items(server);
        server.runCommand("item replace entity @a weapon.offhand with minecraft:air");
        server.runCommand("item replace entity @a inventory.0 with minecraft:arrow 64");
        context.runOnClient(c -> {
            VibeFabric.HUD.elements.forEach(e -> e.shown.set("Off"));
            VibeFabric.MODULES.players.module.enabled().set("Off");
            v.animations.enabled().set("On");
            s.itemTypes.setValue(Set.of("Swords", "Bow"));
            for (String type : List.of("Swords", "Bow")) s.itemStyles.get(type).setValue(dev.vibe.fabric.module.AnimationSettings.COUNTER_STRIKE);
            s.offerSkins(dev.vibe.game.slots.WeaponCase.everything());
            s.butterflyInspect.setValue("Classic");
        });
        // The advancement lines from the new items need to fade out first.
        context.waitTicks(240);
        String[] skins = {"Nebula", "Aurora", "Heat Tint", "Koi", "Damascus", "Oil Slick", "Kintsugi", "Magma", "Circuit", "Malachite", "Glacier", "Aurora", "Nebula"};
        int i = 0;
        for (var weapon : dev.vibe.fabric.render.Weapon.all()) {
            String skin = skins[i++];
            boolean knife = weapon instanceof dev.vibe.fabric.render.KnifeType;
            attempt("weapon " + weapon.label(), () -> {
                context.runOnClient(c -> {
                    c.player.getInventory().setSelectedSlot(knife ? 0 : 1);
                    s.skinSetting(weapon).setValue(skin);
                    s.use(weapon);
                });
                context.waitTicks(30);
                String file = (knife ? "Knife" : "Gun") + weapon.label().replace(" ", "");
                shot(context, file);
                context.runOnClient(c -> { if (knife) dev.vibe.fabric.render.KnifeView.inspect(); else dev.vibe.fabric.render.GunView.inspect(); });
                context.waitTicks(22);
                shot(context, file + "-Inspect");
                context.waitTicks(80);
            });
        }
        context.runOnClient(c -> v.animations.enabled().set("Off"));
    }

    private static void games(ClientGameTestContext context) {
        var m = VibeFabric.MODULES;
        for (var game : List.of(m.gta7, m.gta8.module, m.battlefront)) attempt(game.key(), () -> {
            context.runOnClient(c -> c.gui.setScreen(new dev.vibe.fabric.arcade.ArcadeScreen(m, game)));
            context.waitTicks(game == m.gta8.module ? 90 : 40);
            context.getInput().moveCursor(0, -330);
            context.waitTicks(6);
            shot(context, "Game-" + game.key());
            if (game == m.battlefront) {
                context.runOnClient(c -> {
                    var s = c.gui.screen();
                    float scale = Math.min(s.width / 960f, s.height / 540f);
                    s.mouseClicked(mouse(s.width * .5f + 322 * scale, s.height * .5f + 196 * scale, 1), false);
                });
                context.waitTicks(30);
                shot(context, "Game-battlefront-battle");
            }
            context.runOnClient(c -> c.gui.setScreen(new VibeHome()));
            context.waitTicks(5);
        });
    }

    private static void casino(ClientGameTestContext context) throws Exception {
        Path save = Files.createTempDirectory("vibe-casino").resolve("web.dat");
        var s = context.computeOnClient(c -> {
            SlotEconomy.load(save).confirmAdultAge(30);
            var slots = new SlotsScreen(new VibeHome(), save);
            c.gui.setScreen(slots);
            return slots;
        });
        context.waitTicks(20);
        shot(context, "CasinoFloor");
        context.runOnClient(c -> s.keyPressed(new KeyEvent(KEY_W, 0, 0, false)));
        context.waitTicks(16);
        context.runOnClient(c -> s.keyReleased(new KeyEvent(KEY_W, 0, 0, false)));
        context.waitTicks(4);
        shot(context, "CasinoWalk");
        context.runOnClient(c -> { s.keyPressed(new KeyEvent(KEY_TAB, 0, 0, false)); });
        context.waitTicks(10);
        shot(context, "CasinoSlots");
        attempt("blackjack", () -> {
            context.runOnClient(c -> { at(s, .13, .39); at(s, .71, .565); });
            context.waitTicks(30);
            shot(context, "CasinoBlackjack");
            shot(context, "CasinoBlackjack2");
            context.runOnClient(c -> at(s, .54, .565));
            context.waitTicks(60);
            context.runOnClient(c -> { s.onClose(); s.keyPressed(new KeyEvent(KEY_TAB, 0, 0, false)); });
        });
        attempt("roulette", () -> {
            context.runOnClient(c -> { at(s, .13, .545); at(s, .71, .565); });
            context.waitTicks(20);
            shot(context, "CasinoRoulette");
            context.waitTicks(60);
        });
        attempt("weapon cases", () -> {
            context.runOnClient(c -> { at(s, .13, .47); at(s, .724, .133); });
            context.waitTicks(12);
            shot(context, "CasinoKnifeCase");
            context.runOnClient(c -> at(s, .62, .388));
            context.waitTicks(26);
            shot(context, "CasinoKnifeSpin");
            context.waitTicks(200);
            shot(context, "CasinoKnifeWin");
            context.runOnClient(c -> { s.onClose(); s.keyPressed(new KeyEvent(KEY_TAB, 0, 0, false)); });
            context.waitTicks(5);
            context.runOnClient(c -> { at(s, .13, .47); at(s, .8135, .133); });
            context.waitTicks(12);
            shot(context, "CasinoGunCase");
            context.runOnClient(c -> at(s, .62, .388));
            context.waitTicks(26);
            shot(context, "CasinoGunSpin");
            context.waitTicks(200);
            shot(context, "CasinoGunWin");
        });
        context.runOnClient(c -> c.gui.setScreen(new VibeHome()));
        context.waitTicks(5);
    }

    private static void at(SlotsScreen s, double x, double y) {
        var e = mouse(s.width * x, s.height * y, 1);
        s.mouseClicked(e, false);
        s.mouseReleased(e);
    }

    private static MouseButtonEvent mouse(double x, double y, int b) { return new MouseButtonEvent(x, y, new MouseButtonInfo(b, 0)); }

    private static void press(Minecraft c, String name, int button) {
        c.setLastInputType(net.minecraft.client.InputType.MOUSE);
        var b = c.gui.screen().children().stream().filter(AbstractButton.class::isInstance).map(AbstractButton.class::cast)
                .filter(x -> x.getMessage().getString().equalsIgnoreCase(name)).findFirst().orElseThrow(() -> new AssertionError("Missing " + name + " in " + c.gui.screen().children().stream().filter(AbstractButton.class::isInstance).map(q -> ((AbstractButton) q).getMessage().getString()).toList()));
        var e = mouse(b.getX() + Math.min(12, b.getWidth() / 2.0), b.getY() + b.getHeight() / 2.0, button);
        c.gui.screen().mouseClicked(e, false);
        if (c.gui.screen() != null) c.gui.screen().mouseReleased(e);
    }

    private static Map<BlockPos, BlockState> house() {
        var b = new LinkedHashMap<BlockPos, BlockState>();
        for (int x = -4; x <= 4; x++) for (int z = -3; z <= 3; z++) {
            b.put(new BlockPos(x, 0, z), Blocks.COBBLESTONE.defaultBlockState());
            boolean edgeX = Math.abs(x) == 4, edgeZ = Math.abs(z) == 3;
            for (int y = 1; y <= 4; y++) {
                if (edgeX && edgeZ) b.put(new BlockPos(x, y, z), Blocks.OAK_LOG.defaultBlockState());
                else if (edgeX || edgeZ) {
                    if (z == -3 && x == 0 && y < 3) continue;
                    boolean window = y == 2 && (Math.abs(x) == 2 || edgeX && z == 0) || y == 3 && Math.abs(x) == 2;
                    b.put(new BlockPos(x, y, z), window ? Blocks.GLASS.defaultBlockState() : Blocks.OAK_PLANKS.defaultBlockState());
                }
            }
        }
        for (int step = 0; step <= 4; step++) for (int x = -5; x <= 5; x++) for (int side : new int[]{-1, 1}) {
            int z = side * (4 - step);
            b.put(new BlockPos(x, 4 + step, z), Blocks.DARK_OAK_PLANKS.defaultBlockState());
            if (Math.abs(x) == 4) for (int y = 5; y < 4 + step; y++) b.put(new BlockPos(x, y, z), Blocks.OAK_PLANKS.defaultBlockState());
        }
        for (int y = 1; y <= 10; y++) b.put(new BlockPos(3, y, 1), Blocks.BRICKS.defaultBlockState());
        return b;
    }

    // ---- playground data ----

    private static boolean visible(Modules.Option o) { try { return o.visible(); } catch (Throwable t) { return false; } }

    private record Flip(int option, String choice) { }

    private static boolean[] state(List<Modules.Option> list) {
        var out = new boolean[list.size()];
        for (int i = 0; i < out.length; i++) out[i] = visible(list.get(i));
        return out;
    }

    private static List<Flip> flips(List<Modules.Option> list) {
        var out = new ArrayList<Flip>();
        for (int i = 0; i < list.size(); i++) {
            var o = list.get(i);
            if (o.numeric() || o.color() || o.json() || o.choices().isEmpty() || o.choices().size() > 40) continue;
            for (String choice : o.choices()) if (o.multi() || !choice.equals(o.value())) out.add(new Flip(i, choice));
        }
        return out;
    }

    private static String test(List<Modules.Option> list, Flip f, boolean on) {
        var o = list.get(f.option);
        if (o.multi()) return (on ? "" : "!") + "s" + f.option + ".isSelected(" + new com.google.gson.JsonPrimitive(f.choice) + ")";
        if (o.choices().equals(List.of("Off", "On"))) return (f.choice.equals("On") ? "" : "!") + "s" + f.option + ".isEnabled()";
        return "s" + f.option + ".is(" + new com.google.gson.JsonPrimitive(f.choice) + ")";
    }

    private static void apply(Modules.Option o, String choice) {
        try {
            if (!o.multi()) { o.set(choice); return; }
            var picked = new ArrayList<String>();
            for (String x : o.choices()) if (o.selected(x) != x.equals(choice)) picked.add(x);
            o.set(String.join(",", picked));
        } catch (Throwable ignored) { }
    }

    private static void dump(Minecraft c) throws Exception {
        var root = new JsonObject();
        var modules = new JsonArray();
        int count = 0;
        for (var module : VibeFabric.MODULES.all) {
            var item = new JsonObject();
            item.addProperty("id", module.key());
            item.addProperty("name", module.name());
            item.addProperty("description", module.description());
            item.addProperty("category", module.category());
            var key = VibeFabric.moduleKey(module);
            item.addProperty("key", key == null || key.equals(UNKNOWN) ? "NONE" : key.getDisplayName().getString());
            item.addProperty("enabled", module.active());
            var list = module.options();
            boolean probe = module != VibeFabric.MODULES.language;
            var base = state(list);
            var show = new ArrayList<Set<String>>();
            var hide = new ArrayList<Set<String>>();
            for (int i = 0; i < list.size(); i++) { show.add(new LinkedHashSet<>()); hide.add(new LinkedHashSet<>()); }
            if (probe) {
                var first = flips(list);
                var before = list.stream().map(Modules.Option::value).toList();
                var deep = new ArrayList<Flip>();
                long limit = System.nanoTime() + 20_000_000_000L;
                for (var f : first) {
                    var o = list.get(f.option);
                    boolean on = !o.multi() || !o.selected(f.choice);
                    apply(o, f.choice);
                    var now = state(list);
                    boolean opened = false;
                    for (int i = 0; i < now.length; i++) if (now[i] != base[i] && i != f.option) {
                        if (now[i]) { show.get(i).add(test(list, f, on)); opened = true; }
                        else hide.get(i).add("!(" + test(list, f, on) + ")");
                    }
                    if (opened) deep.add(f);
                    o.set(before.get(f.option));
                }
                for (var f : deep) {
                    if (System.nanoTime() > limit) { System.out.println("WEBSHOT slow " + module.name()); break; }
                    var o = list.get(f.option);
                    boolean on = !o.multi() || !o.selected(f.choice);
                    String outer = test(list, f, on);
                    apply(o, f.choice);
                    var middle = state(list);
                    for (int i = 0; i < middle.length; i++) if (middle[i] && !base[i]) {
                        // Settings opened by this choice can still depend on a second one.
                        var inner = list.get(i);
                        if (inner.numeric() || inner.color() || inner.json() || inner.choices().isEmpty() || inner.choices().size() > 40) continue;
                        String saved = inner.value();
                        for (String choice : inner.choices()) {
                            if (!inner.multi() && choice.equals(saved)) continue;
                            var g = new Flip(i, choice);
                            boolean gOn = !inner.multi() || !inner.selected(choice);
                            apply(inner, choice);
                            var now = state(list);
                            for (int k = 0; k < now.length; k++) if (now[k] && !middle[k] && !base[k] && k != i && show.get(k).size() < 40)
                                show.get(k).add("(" + outer + " && " + test(list, g, gOn) + ")");
                            inner.set(saved);
                        }
                    }
                    o.set(before.get(f.option));
                }
                for (int i = 0; i < list.size(); i++) if (!list.get(i).value().equals(before.get(i)))
                    System.out.println("WEBSHOT changed " + module.name() + " / " + list.get(i).label());
            }
            var settings = new JsonArray();
            var ids = new HashSet<String>();
            for (int i = 0; i < list.size(); i++) {
                var o = list.get(i);
                if (o.text() || o.json() || o.action()) continue;
                boolean reachable = base[i] || !show.get(i).isEmpty();
                var s = new JsonObject();
                String id = o.label();
                for (int n = 2; !ids.add(id); n++) id = o.label() + " " + n;
                s.addProperty("id", id);
                s.addProperty("variable", "s" + i);
                s.addProperty("name", o.label());
                if (o.color()) {
                    s.addProperty("type", "color");
                    int argb = o.argb();
                    s.addProperty("default", String.format(Locale.ROOT, "#%06x", argb & 0xffffff));
                    s.addProperty("alpha", o.hasOpacity() ? argb >>> 24 : 255);
                } else if (o.ranged()) {
                    s.addProperty("type", "range");
                    var d = new JsonArray(); d.add(o.lower()); d.add(o.upper());
                    s.add("default", d);
                    s.addProperty("min", o.minimum()); s.addProperty("max", o.maximum());
                } else if (o.multi()) {
                    s.addProperty("type", "multiselect");
                    var all = new JsonArray(); var d = new JsonArray();
                    for (String x : o.choices()) { all.add(x); if (o.selected(x)) d.add(x); }
                    s.add("options", all); s.add("default", d);
                } else if (o.numeric()) {
                    s.addProperty("type", "number");
                    s.addProperty("default", o.decimal());
                    s.addProperty("min", o.minimum()); s.addProperty("max", o.maximum());
                } else if (o.editableText()) {
                    s.addProperty("type", "string");
                    s.addProperty("default", o.value()); s.addProperty("maxLength", o.maxLength());
                } else if (o.choices().equals(List.of("Off", "On"))) {
                    s.addProperty("type", "boolean"); s.addProperty("default", o.on());
                } else {
                    s.addProperty("type", "mode"); s.addProperty("default", o.value());
                    var all = new JsonArray(); o.choices().forEach(all::add);
                    s.add("options", all);
                }
                if (o.ranged() || o.numeric()) {
                    double step = 0;
                    try { var f = Modules.Option.class.getDeclaredField("step"); f.setAccessible(true); step = f.getDouble(o); } catch (Exception ignored) { }
                    s.addProperty("step", step);
                }
                if (!base[i]) s.addProperty("condition", reachable ? String.join(" || ", show.get(i)) : "false");
                else if (!hide.get(i).isEmpty()) s.addProperty("condition", String.join(" && ", hide.get(i)));
                settings.add(s);
                count++;
            }
            item.add("settings", settings);
            modules.add(item);
        }
        root.add("modules", modules);
        root.addProperty("settingCount", count);
        Files.createDirectories(OUT);
        Files.writeString(OUT.resolve("client-raw.json"), root.toString());
        System.out.println("WEBSHOT modules " + modules.size() + " settings " + count);
    }
}
